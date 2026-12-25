import React, { createContext, useContext } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';

export interface CartItem {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  sku: string;
  storage?: string | null;
  color?: string | null;
  condition: string;
  imageUrl?: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
}

export interface CartSummary {
  id: string;
  items: CartItem[];
  subtotal: number;
  discountTotal: number;
  estimatedShipping: number;
  total: number;
  itemCount: number;
}

interface CartContextValue {
  cart: CartSummary | null;
  itemCount: number;
  isLoading: boolean;
  addItem: (variantId: string, quantity?: number) => Promise<void>;
  updateItem: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => {
      const res = await apiRequest<CartSummary>('/cart');
      return res.data;
    },
    retry: false,
  });

  const addMutation = useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: string; quantity: number }) =>
      apiRequest<CartSummary>('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ variantId, quantity }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      apiRequest<CartSummary>(`/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiRequest<CartSummary>(`/cart/items/${itemId}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
    },
  });

  return (
    <CartContext.Provider
      value={{
        cart: data ?? null,
        itemCount: data?.itemCount ?? 0,
        isLoading,
        addItem: async (variantId, quantity = 1) => {
          await addMutation.mutateAsync({ variantId, quantity });
        },
        updateItem: async (itemId, quantity) => {
          await updateMutation.mutateAsync({ itemId, quantity });
        },
        removeItem: async (itemId) => {
          await removeMutation.mutateAsync(itemId);
        },
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
