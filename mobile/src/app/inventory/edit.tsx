import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { Alert } from '@/utils/alert';
import { Button, Card, ErrorBanner, Header, Input, Row, Screen, Skeleton, T } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { api, errMsg } from '@/services/api';
import type { Product } from '@/services/types';
import { money } from '@/utils/format';

const EMPTY = {
  name: '',
  sku: '',
  category: 'General',
  purchase_price: '',
  selling_price: '',
  quantity: '',
  min_stock: '5',
  unit: 'pcs',
  supplier: '',
  supplier_phone: '',
  description: '',
};

export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { business } = useAuth();
  const [f, setF] = useState(EMPTY);
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!id) return;
    api<Product>(`/api/products/${id}`)
      .then((p) => {
        setF({
          name: p.name,
          sku: p.sku,
          category: p.category,
          purchase_price: String(p.purchase_price),
          selling_price: String(p.selling_price),
          quantity: String(p.quantity),
          min_stock: String(p.min_stock),
          unit: p.unit,
          supplier: p.supplier ?? '',
          supplier_phone: p.supplier_phone ?? '',
          description: p.description ?? '',
        });
        setImage(p.image ?? null);
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, [id]);

  const pickImage = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (r.canceled || !r.assets?.[0]) return;
    const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 400 } }], {
      compress: 0.6,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    if (small.base64) setImage(`data:image/jpeg;base64,${small.base64}`);
  };

  const save = async () => {
    const num = (v: string) => Number(v.replace(/,/g, ''));
    if (!f.name.trim() || !f.sku.trim()) return setError('Name and SKU are required.');
    for (const k of ['purchase_price', 'selling_price', 'quantity', 'min_stock'] as const)
      if (f[k] === '' || isNaN(num(f[k])) || num(f[k]) < 0) return setError(`Enter a valid ${k.replace('_', ' ')}.`);
    setBusy(true);
    setError(null);
    const body = {
      ...f,
      name: f.name.trim(),
      sku: f.sku.trim().toUpperCase(),
      purchase_price: num(f.purchase_price),
      selling_price: num(f.selling_price),
      quantity: Math.round(num(f.quantity)),
      min_stock: Math.round(num(f.min_stock)),
      supplier: f.supplier || null,
      supplier_phone: f.supplier_phone || null,
      description: f.description || null,
      image,
    };
    try {
      if (id) await api(`/api/products/${id}`, { method: 'PUT', body });
      else await api('/api/products', { body });
      router.back();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete product?', `${f.name} will be permanently removed from your inventory.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/api/products/${id}`, { method: 'DELETE' });
            router.back();
          } catch (e) {
            setError(errMsg(e));
          }
        },
      },
    ]);

  const pp = Number(f.purchase_price) || 0;
  const sp = Number(f.selling_price) || 0;
  const margin = sp > 0 ? ((sp - pp) / sp) * 100 : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Header
          title={id ? 'Edit product' : 'New product'}
          onBack={() => router.back()}
          right={
            id ? (
              <Pressable onPress={remove} hitSlop={8} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.dangerBg, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="trash-outline" size={20} color={c.danger} />
              </Pressable>
            ) : null
          }
        />
        {loading ? (
          <View style={{ gap: 12 }}>
            <Skeleton h={100} />
            <Skeleton h={50} />
            <Skeleton h={50} />
          </View>
        ) : (
          <>
            <Pressable onPress={pickImage} style={{ alignSelf: 'center', marginVertical: 12 }}>
              {image ? (
                <Image source={{ uri: image }} style={{ width: 110, height: 110, borderRadius: 28 }} />
              ) : (
                <View style={{ width: 110, height: 110, borderRadius: 28, backgroundColor: c.surface2, borderWidth: 1, borderStyle: 'dashed', borderColor: c.faint, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Ionicons name="camera-outline" size={28} color={c.muted} />
                  <T v="tiny" color={c.muted}>
                    Add photo
                  </T>
                </View>
              )}
            </Pressable>
            <Input label="Product name" value={f.name} onChangeText={set('name')} placeholder="e.g. Amul Butter 500g" />
            <Row style={{ gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Input label="SKU" value={f.sku} onChangeText={set('sku')} autoCapitalize="characters" placeholder="DRY-001" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Category" value={f.category} onChangeText={set('category')} />
              </View>
            </Row>
            <Row style={{ gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Input label="Purchase price" value={f.purchase_price} onChangeText={set('purchase_price')} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Selling price" value={f.selling_price} onChangeText={set('selling_price')} keyboardType="decimal-pad" />
              </View>
            </Row>
            {sp > 0 ? (
              <Card style={{ padding: 12, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="small" color={c.muted}>
                  Profit per unit: <T v="small" style={{ fontWeight: '700' }}>{money(sp - pp, business?.currency)}</T>
                </T>
                <T v="small" color={margin >= 0 ? c.success : c.danger} style={{ fontWeight: '700' }}>
                  {margin.toFixed(1)}% margin
                </T>
              </Card>
            ) : null}
            <Row style={{ gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Input label="Quantity" value={f.quantity} onChangeText={set('quantity')} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Min. stock alert" value={f.min_stock} onChangeText={set('min_stock')} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 0.8 }}>
                <Input label="Unit" value={f.unit} onChangeText={set('unit')} />
              </View>
            </Row>
            <Input label="Supplier (optional)" icon="business-outline" value={f.supplier} onChangeText={set('supplier')} />
            <Input label="Supplier phone (optional)" icon="call-outline" value={f.supplier_phone} onChangeText={set('supplier_phone')} keyboardType="phone-pad" />
            <Input label="Description (optional)" value={f.description} onChangeText={set('description')} multiline placeholder="Tip: generate one in AI Studio" />
            {error ? <ErrorBanner message={error} /> : null}
            <Button title={id ? 'Save changes' : 'Add product'} icon="checkmark" onPress={save} loading={busy} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
