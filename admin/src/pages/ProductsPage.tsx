import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function ProductsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [showTaxonomy, setShowTaxonomy] = useState(false);
  const [variantProductId, setVariantProductId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const [newBrand, setNewBrand] = useState('');
  const [newCategory, setNewCategory] = useState('');

  const [vSku, setVSku] = useState('');
  const [vStorage, setVStorage] = useState('');
  const [vColor, setVColor] = useState('');
  const [vPrice, setVPrice] = useState('');
  const [vStock, setVStock] = useState('5');

  const { data: products } = useQuery({
    queryKey: ['admin', 'products'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            name: string;
            model: string;
            condition: string;
            status: string;
            brand_name: string;
            category_name: string;
            total_on_hand: number;
            variant_count: number;
            base_price: string;
          }>
        >('/admin/products')
      ).data,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await apiRequest<Array<{ id: string; name: string }>>('/brands')).data,
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await apiRequest<Array<{ id: string; name: string }>>('/categories')).data,
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const slug =
      name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString().slice(-4);
    await apiRequest('/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name,
        slug,
        model,
        brandId,
        categoryId,
        description: `${name} (${model}) — configured via Admin Console.`,
        condition: 'new',
        sku,
        price: Number(price),
        initialStock: Number(stock),
      }),
    });
    setShowCreate(false);
    setName('');
    setModel('');
    setSku('');
    setPrice('');
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  }

  async function handleAddBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!newBrand.trim()) return;
    await apiRequest('/admin/brands', {
      method: 'POST',
      body: JSON.stringify({ name: newBrand.trim(), supportsProducts: true, supportsRepairs: true }),
    });
    setNewBrand('');
    queryClient.invalidateQueries({ queryKey: ['brands'] });
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategory.trim()) return;
    await apiRequest('/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCategory.trim() }),
    });
    setNewCategory('');
    queryClient.invalidateQueries({ queryKey: ['categories'] });
  }

  async function handleAddVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!variantProductId) return;
    await apiRequest(`/admin/products/${variantProductId}/variants`, {
      method: 'POST',
      body: JSON.stringify({
        sku: vSku,
        storage: vStorage || undefined,
        color: vColor || undefined,
        price: Number(vPrice),
        initialStock: Number(vStock),
      }),
    });
    setVariantProductId(null);
    setVSku('');
    setVStorage('');
    setVColor('');
    setVPrice('');
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  }

  async function archiveProduct(id: string) {
    if (!window.confirm('Archive this product from the storefront?')) return;
    await apiRequest(`/admin/products/${id}/archive`, { method: 'PATCH' });
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Products, Brands &amp; Categories</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowTaxonomy((v) => !v)}>
            {showTaxonomy ? 'Close Brands/Categories' : 'Manage Brands & Categories'}
          </Button>
          <Button onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Cancel' : '+ Add Product'}
          </Button>
        </div>
      </div>

      {showTaxonomy && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle>Add Brand</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddBrand} className="flex gap-2">
                <Input required placeholder="Brand Name (e.g. Tecno)" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} />
                <Button type="submit">Add</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Add Category</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <Input required placeholder="Category Name (e.g. Screen Protectors)" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
                <Button type="submit">Add</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {showCreate && (
        <Card>
          <CardHeader><CardTitle>New Product &amp; Initial Variant</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid sm:grid-cols-3 gap-3">
              <Input required placeholder="Product Name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input required placeholder="Model Code" value={model} onChange={(e) => setModel(e.target.value)} />
              <Input required placeholder="Initial SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
              <select required value={brandId} onChange={(e) => setBrandId(e.target.value)} className="h-10 rounded-md border px-3 text-sm bg-card">
                <option value="">Select Brand</option>
                {(brands || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-10 rounded-md border px-3 text-sm bg-card">
                <option value="">Select Category</option>
                {(categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Input required type="number" step="0.01" placeholder="Price (ETB)" value={price} onChange={(e) => setPrice(e.target.value)} />
              <Input required type="number" placeholder="Initial Stock" value={stock} onChange={(e) => setStock(e.target.value)} />
              <Button type="submit">Create Product</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {variantProductId && (
        <Card>
          <CardHeader><CardTitle>Add Product Variant</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleAddVariant} className="grid sm:grid-cols-3 gap-3">
              <Input required placeholder="Variant SKU" value={vSku} onChange={(e) => setVSku(e.target.value)} />
              <Input placeholder="Storage (e.g. 256GB)" value={vStorage} onChange={(e) => setVStorage(e.target.value)} />
              <Input placeholder="Color (e.g. Black)" value={vColor} onChange={(e) => setVColor(e.target.value)} />
              <Input required type="number" step="0.01" placeholder="Price (ETB)" value={vPrice} onChange={(e) => setVPrice(e.target.value)} />
              <Input required type="number" placeholder="Initial Stock" value={vStock} onChange={(e) => setVStock(e.target.value)} />
              <div className="flex gap-2">
                <Button type="submit">Save Variant</Button>
                <Button type="button" variant="outline" onClick={() => setVariantProductId(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">Brand / Category</th>
                <th className="p-3 font-medium">Variants</th>
                <th className="p-3 font-medium">Base Price</th>
                <th className="p-3 font-medium">On Hand</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(products || []).map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-medium">{p.name}</td>
                  <td className="p-3 text-muted-foreground">{p.brand_name} · {p.category_name}</td>
                  <td className="p-3">{p.variant_count}</td>
                  <td className="p-3">{formatCurrency(p.base_price)}</td>
                  <td className="p-3">{p.total_on_hand}</td>
                  <td className="p-3"><Badge variant="success">{p.status}</Badge></td>
                  <td className="p-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setVariantProductId(p.id)}>+ Variant</Button>
                    <Button size="sm" variant="destructive" onClick={() => archiveProduct(p.id)}>Archive</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
