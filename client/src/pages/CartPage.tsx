import { Link } from 'react-router-dom';
import { Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '@/hooks/useCart';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function CartPage() {
  const { cart, isLoading, updateItem, removeItem } = useCart();

  if (isLoading) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-muted-foreground">Loading cart...</div>;
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <ShoppingBag className="h-12 w-12 mx-auto text-muted-foreground" />
        <h1 className="text-2xl font-bold">Your Cart is Empty</h1>
        <p className="text-sm text-muted-foreground">
          Browse our smartphones, tablets, and accessories to get started.
        </p>
        <Link to="/catalog">
          <Button>Browse Catalog</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-2xl sm:text-3xl font-bold mb-8">Shopping Cart</h1>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {cart.items.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 rounded-lg bg-muted overflow-hidden shrink-0">
                    {item.imageUrl && (
                      <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div>
                    <Link to={`/products/${item.productSlug}`} className="font-semibold hover:text-primary">
                      {item.productName}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {[item.storage, item.color].filter(Boolean).join(' · ') || item.sku}
                    </p>
                    <p className="text-sm font-medium mt-1">{formatCurrency(item.unitPrice)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="flex items-center border rounded-md">
                    <button
                      type="button"
                      className="px-2.5 py-1 text-sm"
                      onClick={() => updateItem(item.id, item.quantity - 1)}
                    >
                      -
                    </button>
                    <span className="px-3 text-sm">{item.quantity}</span>
                    <button
                      type="button"
                      className="px-2.5 py-1 text-sm"
                      disabled={item.quantity >= item.availableStock}
                      onClick={() => updateItem(item.id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <div className="text-right min-w-[80px] font-semibold">
                    {formatCurrency(item.lineTotal)}
                  </div>
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => removeItem(item.id)}
                    className="p-2 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="h-fit">
          <CardContent className="p-6 space-y-4">
            <h2 className="text-lg font-semibold">Order Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(cart.subtotal)}</span>
              </div>
              {cart.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Savings</span>
                  <span>-{formatCurrency(cart.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Estimated Shipping</span>
                <span>{cart.estimatedShipping === 0 ? 'Free' : formatCurrency(cart.estimatedShipping)}</span>
              </div>
              <div className="border-t pt-3 flex justify-between font-bold text-base">
                <span>Total</span>
                <span>{formatCurrency(cart.total)}</span>
              </div>
            </div>
            <Link to="/checkout" className="block">
              <Button className="w-full" size="lg">
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Sticky Mobile Checkout Bar */}
      <div className="fixed bottom-16 left-0 right-0 z-40 md:hidden border-t border-blue-100 bg-white/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_-4px_16px_rgba(30,58,138,0.08)] transform-gpu">
        <div>
          <p className="text-[11px] text-muted-foreground">{cart.itemCount} item(s)</p>
          <p className="text-base font-bold tabular-nums">{formatCurrency(cart.total)}</p>
        </div>
        <Link to="/checkout">
          <Button className="rounded-full px-5">
            Checkout <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
