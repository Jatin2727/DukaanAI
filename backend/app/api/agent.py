"""Agentic AI: multi-step business tasks with tool execution logs and human approval."""
import logging

from fastapi import APIRouter, Depends, HTTPException

from app.agents.runner import business_system_prompt, run_tool_loop
from app.agents.tools import AGENT_TOOLS, ToolContext
from app.api.business import public_po
from app.api.deps import CurrentUser, current_user
from app.core.db import get_db, new_id, utcnow
from app.core.ratelimit import enforce_ai_rate_limit
from app.models.schemas import AgentApproveIn, AgentRunIn
from app.services.llm import check_quota

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/agent", tags=["agent"])

PRESET_GOALS = [
    {"id": "reorder", "title": "Prepare a reorder list", "goal": "Check my inventory and prepare a reorder list. Create purchase order drafts grouped by supplier."},
    {"id": "weekly", "title": "Weekly performance review", "goal": "Review this week's sales and expenses, compare with my inventory position and tell me the 3 most important actions."},
    {"id": "alerts", "title": "Low-stock alerts", "goal": "Find every product that is low or out of stock and create an in-app low-stock alert for them."},
    {"id": "profit", "title": "Profit check", "goal": "Calculate this month's net profit, identify my highest expense categories and suggest where to cut costs."},
]


async def public_task(t: dict) -> dict:
    pos = [public_po(po) async for po in get_db().purchase_orders.find({"task_id": t["_id"], "business_id": t["business_id"]})]
    return {"id": t["_id"], "goal": t["goal"], "status": t["status"], "states": t.get("states", []),
            "steps": t.get("steps", []), "result": t.get("result"), "error": t.get("error"),
            "purchase_orders": pos, "created_at": t["created_at"].isoformat(),
            "completed_at": t["completed_at"].isoformat() if t.get("completed_at") else None}


@router.get("/presets")
async def presets():
    return {"items": PRESET_GOALS}


@router.post("/run")
async def run(body: AgentRunIn, cu: CurrentUser = Depends(current_user)):
    enforce_ai_rate_limit(cu.business_id)
    await check_quota(cu.business_id)
    db = get_db()
    task = {"_id": new_id(), "business_id": cu.business_id, "goal": body.goal, "status": "running",
            "states": [{"state": "understanding", "at": utcnow().isoformat()}], "steps": [], "created_at": utcnow()}
    await db.agent_tasks.insert_one(task)
    ctx = ToolContext(business_id=cu.business_id, task_id=task["_id"], currency=cu.business.get("currency", "INR"))
    steps: list[dict] = []
    try:
        task["states"].append({"state": "executing_tools", "at": utcnow().isoformat()})
        result, steps = await run_tool_loop(ctx=ctx, system=business_system_prompt(cu.business, "agent"),
                                            messages=[{"role": "user", "text": body.goal}], allowed=AGENT_TOOLS,
                                            feature="agent", steps=steps)
        pending = await db.purchase_orders.count_documents({"task_id": task["_id"], "status": "pending_approval"})
        status = "awaiting_approval" if pending else "completed"
        task["states"].append({"state": status, "at": utcnow().isoformat()})
        update = {"status": status, "steps": steps, "result": result, "states": task["states"]}
        if status == "completed":
            update["completed_at"] = utcnow()
    except HTTPException as e:
        task["states"].append({"state": "failed", "at": utcnow().isoformat()})
        update = {"status": "failed", "steps": steps, "error": e.detail, "states": task["states"], "completed_at": utcnow()}
    except Exception:
        log.exception("Agent task %s failed", task["_id"])
        task["states"].append({"state": "failed", "at": utcnow().isoformat()})
        update = {"status": "failed", "steps": steps, "error": "The agent hit an unexpected error.",
                  "states": task["states"], "completed_at": utcnow()}
    await db.agent_tasks.update_one({"_id": task["_id"]}, {"$set": update})
    return await public_task(await db.agent_tasks.find_one({"_id": task["_id"]}))


@router.get("/tasks")
async def list_tasks(cu: CurrentUser = Depends(current_user)):
    items = []
    async for t in get_db().agent_tasks.find({"business_id": cu.business_id}).sort("created_at", -1).limit(30):
        items.append(await public_task(t))
    return {"items": items}


@router.get("/tasks/{task_id}")
async def get_task(task_id: str, cu: CurrentUser = Depends(current_user)):
    t = await get_db().agent_tasks.find_one({"_id": task_id, "business_id": cu.business_id})
    if not t:
        raise HTTPException(status_code=404, detail="Task not found")
    return await public_task(t)


@router.post("/approve")
async def approve(body: AgentApproveIn, cu: CurrentUser = Depends(current_user)):
    """Human-in-the-loop decision on a draft purchase order. Approving marks it approved in DukaanAI;
    it is NOT transmitted to the supplier or paid; the owner shares it themselves."""
    db = get_db()
    task = await db.agent_tasks.find_one({"_id": body.task_id, "business_id": cu.business_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    po = await db.purchase_orders.find_one({"_id": body.purchase_order_id, "task_id": body.task_id,
                                            "business_id": cu.business_id})
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po["status"] != "pending_approval":
        raise HTTPException(status_code=409, detail=f"Purchase order is already {po['status']}.")
    new_status = "approved" if body.decision == "approve" else "rejected"
    await db.purchase_orders.update_one({"_id": po["_id"]}, {"$set": {"status": new_status, "decided_at": utcnow(),
                                                                       "decided_by": cu.user["_id"]}})
    remaining = await db.purchase_orders.count_documents({"task_id": body.task_id, "status": "pending_approval"})
    if remaining == 0 and task["status"] == "awaiting_approval":
        states = task.get("states", []) + [{"state": "completed", "at": utcnow().isoformat()}]
        await db.agent_tasks.update_one({"_id": task["_id"]}, {"$set": {"status": "completed", "states": states,
                                                                         "completed_at": utcnow()}})
    return await public_task(await db.agent_tasks.find_one({"_id": task["_id"]}))
