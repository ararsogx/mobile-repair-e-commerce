import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { ProductCard, type ProductListItem } from '@/components/ProductCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const brand = searchParams.get('brand') || '';
  const condition = searchParams.get('condition') || '';
  const storage = searchParams.get('storage') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sort = searchParams.get('sort') || 'newest';
  const inStock = searchParams.get('inStock') || '';
  const page = Number(searchParams.get('page') || '1');

  const queryString = searchParams.toString();

  const { data, isLoading } = useQuery({
    queryKey: ['catalog', queryString],
    queryFn: () => apiRequest<ProductListItem[]>(`/products?${queryString}`),
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; slug: string }>>('/categories')).data,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands', 'products'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; slug: string }>>('/brands?purpose=products')).data,
  });

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.set('page', '1');
    setSearchParams(next);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Device &amp; Accessory Catalog</h1>
          <p className="text-sm text-muted-foreground">
            {data?.meta?.total ?? 0} product(s) found
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            {mobileFiltersOpen ? <X className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
            Filters
          </Button>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="h-10 flex-1 sm:flex-none rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="newest">Newest</option>
            <option value="popularity">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-8">
        {/* Filter Sidebar (collapsible on mobile/tablet, sticky on desktop) */}
        <aside
          className={`${
            mobileFiltersOpen ? 'block' : 'hidden'
          } lg:block space-y-5 rounded-2xl border bg-card p-5 h-fit lg:sticky lg:top-32`}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" /> Filters
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchParams({});
                setMobileFiltersOpen(false);
              }}
              className="text-xs font-medium text-primary hover:underline"
            >
              Reset all
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Search</label>
            <Input
              placeholder="Model, brand, keyword..."
              value={q}
              onChange={(e) => updateFilter('q', e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Category</label>
            <select
              value={category}
              onChange={(e) => updateFilter('category', e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All Categories</option>
              {(categories || []).map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Brand</label>
            <select
              value={brand}
              onChange={(e) => updateFilter('brand', e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All Brands</option>
              {(brands || []).map((b) => (
                <option key={b.id} value={b.slug}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Condition</label>
            <select
              value={condition}
              onChange={(e) => updateFilter('condition', e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All Conditions</option>
              <option value="new">New</option>
              <option value="refurbished">Certified Refurbished</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Storage</label>
            <select
              value={storage}
              onChange={(e) => updateFilter('storage', e.target.value)}
              className="w-full h-10 rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">Any Storage</option>
              <option value="128GB">128GB</option>
              <option value="256GB">256GB</option>
              <option value="512GB">512GB</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Price Range (ETB)</label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => updateFilter('minPrice', e.target.value)}
              />
              <Input
                type="number"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => updateFilter('maxPrice', e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={inStock === 'true'}
              onChange={(e) => updateFilter('inStock', e.target.checked ? 'true' : '')}
              className="rounded border-input"
            />
            In Stock Only
          </label>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-3 space-y-6 min-w-0">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-72 rounded-2xl border bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : data?.data.length === 0 ? (
            <div className="rounded-2xl border bg-card p-12 text-center space-y-3">
              <p className="font-semibold">No products matched your filters</p>
              <Button variant="outline" onClick={() => setSearchParams({})}>
                Clear Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {data?.data.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {data?.meta && data.meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateFilter('page', String(page - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {data.meta.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.meta.totalPages}
                onClick={() => updateFilter('page', String(page + 1))}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
