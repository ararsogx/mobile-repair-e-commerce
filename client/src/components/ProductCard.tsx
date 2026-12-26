import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Sparkles, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from '@/lib/utils';

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  model: string;
  condition: 'new' | 'refurbished';
  warranty_months: number;
  brand_name: string;
  category_name: string;
  primary_image: string | null;
  min_effective_price: string;
  min_price: string;
  has_discount: boolean;
  total_stock: number;
}

export function ProductCard({ product }: { product: ProductListItem }) {
  const [imgFailed, setImgFailed] = useState(false);
  const effective = Number(product.min_effective_price);
  const original = Number(product.min_price);
  const inStock = product.total_stock > 0;
  const lowStock = inStock && product.total_stock <= 5;
  const discountPct =
    product.has_discount && original > effective
      ? Math.round(((original - effective) / original) * 100)
      : 0;

  return (
    <Link
      to={`/products/${product.slug}`}
      className="group rounded-2xl border border-border/80 bg-card overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/5 hover:border-primary/40"
    >
      <div className="aspect-[4/3] bg-gradient-to-b from-slate-50 to-slate-100/80 relative overflow-hidden">
        {product.primary_image && !imgFailed ? (
          <img
            src={product.primary_image}
            alt={product.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Smartphone className="h-8 w-8 text-blue-500/60" />
            <span>{product.brand_name}</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge
            variant={product.condition === 'new' ? 'default' : 'warning'}
            className="shadow-sm backdrop-blur-sm"
          >
            {product.condition === 'new' ? (
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> New
              </span>
            ) : (
              'Certified Refurbished'
            )}
          </Badge>
        </div>

        {discountPct > 0 && (
          <span className="absolute top-3 right-3 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[11px] font-semibold shadow-sm">
            -{discountPct}%
          </span>
        )}

        {!inStock && (
          <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] flex items-center justify-center">
            <Badge variant="destructive" className="text-xs px-3 py-1">
              Out of Stock
            </Badge>
          </div>
        )}
      </div>

      <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
        <div>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-primary truncate">
              {product.brand_name}
            </span>
            <span className="hidden sm:inline text-[11px] text-muted-foreground">{product.category_name}</span>
          </div>
          <h3 className="font-semibold text-xs sm:text-base text-foreground line-clamp-2 mt-1 group-hover:text-primary transition-colors leading-snug">
            {product.name}
          </h3>
        </div>

        <div className="space-y-1.5 sm:space-y-2.5 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 tabular-nums">
            <span className="text-sm sm:text-lg font-bold text-foreground">
              {formatCurrency(effective)}
            </span>
            {discountPct > 0 && (
              <span className="text-[11px] sm:text-xs text-muted-foreground line-through">
                {formatCurrency(original)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <ShieldCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-600 shrink-0" />
              <span>{product.warranty_months}mo</span>
            </span>
            {inStock && (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  lowStock ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    lowStock ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
                {lowStock ? `${product.total_stock} left` : 'In Stock'}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
