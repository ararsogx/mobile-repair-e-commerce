import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, ShoppingBag, Star, Check, ChevronRight, Truck } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ProductCard, type ProductListItem } from '@/components/ProductCard';

interface Variant {
  id: string;
  sku: string;
  storage: string | null;
  color: string | null;
  price: string;
  discounted_price: string | null;
  available_stock: number;
}

interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  model: string;
  description: string;
  specifications?: Record<string, string>;
  condition: 'new' | 'refurbished';
  warranty_months: number;
  brand_name: string;
  category_name: string;
  category_slug: string;
  variants: Variant[];
  images: Array<{ id: string; url: string; alt_text: string }>;
  reviews: Array<{
    id: string;
    rating: number;
    title: string | null;
    comment: string;
    author_name: string;
    is_verified_purchase: boolean;
  }>;
  relatedProducts: ProductListItem[];
}

export function ProductDetailPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { addItem } = useCart();
  const queryClient = useQueryClient();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [imgFailed, setImgFailed] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', slug],
    queryFn: async () => (await apiRequest<ProductDetail>(`/products/${slug}`)).data,
    enabled: Boolean(slug),
  });

  useEffect(() => {
    if (product?.variants?.length) {
      setSelectedVariantId(product.variants[0].id);
      setActiveImageIdx(0);
      setImgFailed(false);
      setQuantity(1);
    }
  }, [product]);

  if (isLoading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-sm text-muted-foreground">Loading product...</div>;
  }

  if (!product) {
    return <div className="max-w-7xl mx-auto px-4 py-16">Product not found.</div>;
  }

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const basePrice = Number(activeVariant?.price || 0);
  const effectivePrice =
    activeVariant?.discounted_price != null ? Number(activeVariant.discounted_price) : basePrice;
  const activeImage = product.images[activeImageIdx] || product.images[0];

  async function handleAddToCart() {
    if (!activeVariant) return;
    setErrorMsg('');
    try {
      await addItem(activeVariant.id, quantity);
      setAddedFeedback(true);
      setTimeout(() => setAddedFeedback(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add item');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link to="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to={`/catalog?category=${product.category_slug}`} className="hover:text-foreground">
          {product.category_name}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground font-medium truncate">{product.name}</span>
      </nav>

      <div className="grid lg:grid-cols-12 gap-10">
        {/* Image Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="rounded-2xl border bg-card overflow-hidden aspect-square">
            {activeImage && !imgFailed ? (
              <img
                src={activeImage.url}
                alt={activeImage.alt_text || product.name}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                No image available
              </div>
            )}
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`h-20 w-20 rounded-xl border overflow-hidden shrink-0 ${
                    idx === activeImageIdx ? 'border-primary ring-2 ring-primary/30' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={img.alt_text} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Details */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={product.condition === 'new' ? 'default' : 'warning'}>
                {product.condition === 'new' ? 'Brand New' : 'Certified Refurbished'}
              </Badge>
              <span className="text-xs font-mono text-muted-foreground">SKU: {activeVariant?.sku}</span>
              {activeVariant && activeVariant.available_stock > 0 ? (
                <Badge variant="success">{activeVariant.available_stock} In Stock</Badge>
              ) : (
                <Badge variant="destructive">Out of Stock</Badge>
              )}
            </div>
            <p className="text-sm font-semibold text-primary">{product.brand_name}</p>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">{product.name}</h1>
          </div>

          <div className="flex items-baseline gap-3 tabular-nums">
            <span className="text-3xl font-bold">{formatCurrency(effectivePrice)}</span>
            {activeVariant?.discounted_price != null && basePrice > effectivePrice && (
              <span className="text-lg text-muted-foreground line-through">
                {formatCurrency(basePrice)}
              </span>
            )}
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">{product.description}</p>

          {/* Variant Selector */}
          <div className="space-y-3">
            <p className="text-sm font-semibold">Select Configuration</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {product.variants.map((v) => {
                const label = [v.storage, v.color].filter(Boolean).join(' · ') || v.sku;
                const isSelected = v.id === activeVariant?.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'bg-card hover:border-foreground/30'
                    }`}
                  >
                    <div className="font-semibold text-sm">{label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                      {formatCurrency(v.discounted_price ?? v.price)} ·{' '}
                      {v.available_stock > 0 ? `${v.available_stock} available` : 'Out of stock'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Add to Cart */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="flex items-center border rounded-full bg-card h-11 px-1">
              <button
                type="button"
                className="px-3.5 text-base font-medium"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                -
              </button>
              <span className="px-3 text-sm font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                className="px-3.5 text-base font-medium"
                onClick={() =>
                  setQuantity((q) => Math.min(activeVariant?.available_stock || 1, q + 1))
                }
              >
                +
              </button>
            </div>

            <Button
              size="lg"
              className="flex-1 min-w-[200px] rounded-full"
              disabled={!activeVariant || activeVariant.available_stock < 1}
              onClick={handleAddToCart}
            >
              {addedFeedback ? (
                <>
                  <Check className="h-4 w-4" /> Added to Cart
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" /> Add to Cart
                </>
              )}
            </Button>

            {addedFeedback && (
              <Link to="/cart">
                <Button variant="outline" size="lg" className="rounded-full">
                  View Cart
                </Button>
              </Link>
            )}
          </div>

          {errorMsg && <p className="text-sm text-destructive">{errorMsg}</p>}

          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl border bg-card p-4 flex items-center gap-3 text-xs sm:text-sm">
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>
                <strong>{product.warranty_months}-month</strong> hardware warranty
              </span>
            </div>
            <div className="rounded-xl border bg-card p-4 flex items-center gap-3 text-xs sm:text-sm">
              <Truck className="h-5 w-5 text-primary shrink-0" />
              <span>Delivery or in-store pickup available</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="space-y-6">
        <h2 className="text-xl font-bold">Customer Reviews ({product.reviews.length})</h2>
        {user && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/products/${product.id}/reviews`, {
                method: 'POST',
                body: JSON.stringify({
                  rating: reviewRating,
                  title: reviewTitle || undefined,
                  comment: reviewComment,
                }),
              });
              setReviewTitle('');
              setReviewComment('');
              setReviewMsg('Review submitted!');
              queryClient.invalidateQueries({ queryKey: ['product', slug] });
            }}
            className="rounded-xl border bg-card p-5 space-y-3 max-w-xl"
          >
            <h3 className="font-semibold text-sm">Write a Review</h3>
            <div className="flex items-center gap-3">
              <label className="text-xs text-muted-foreground">Rating:</label>
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="h-9 rounded-md border px-2 text-sm bg-card"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
              <Input
                placeholder="Review headline (optional)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
              />
            </div>
            <Input
              required
              minLength={5}
              placeholder="Share your experience with this device..."
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
            <div className="flex items-center gap-3">
              <Button type="submit" size="sm">Submit Review</Button>
              {reviewMsg && <span className="text-xs text-emerald-700 font-medium">{reviewMsg}</span>}
            </div>
          </form>
        )}
        {product.reviews.length === 0 ? (
          <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
            No customer reviews yet for this device.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {product.reviews.map((r) => (
              <div key={r.id} className="rounded-xl border bg-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  {r.is_verified_purchase && <Badge variant="success">Verified Purchase</Badge>}
                </div>
                {r.title && <h4 className="font-semibold text-sm">{r.title}</h4>}
                <p className="text-sm text-muted-foreground">{r.comment}</p>
                <p className="text-xs text-muted-foreground">— {r.author_name}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Related Products */}
      {product.relatedProducts.length > 0 && (
        <section className="space-y-4 pb-16 md:pb-0">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Related Products</h2>
            <Link to="/catalog" className="text-sm text-primary hover:underline">View all</Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {product.relatedProducts.map((rp) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}

      {/* Sticky Mobile Add-to-Cart Bar */}
      <div className="fixed bottom-16 left-0 right-0 z-40 md:hidden border-t border-blue-100 bg-white/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_-4px_16px_rgba(30,58,138,0.08)] transform-gpu">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground truncate">{product.name}</p>
          <p className="text-base font-bold tabular-nums text-foreground">{formatCurrency(effectivePrice)}</p>
        </div>
        <Button
          size="md"
          className="rounded-full px-5 shrink-0"
          disabled={!activeVariant || activeVariant.available_stock < 1}
          onClick={handleAddToCart}
        >
          {addedFeedback ? (
            <>
              <Check className="h-4 w-4" /> Added
            </>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" /> Add to Cart
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
