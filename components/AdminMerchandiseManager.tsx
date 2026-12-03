'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Shirt,
  Plus,
  Save,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Package,
  Sliders,
  Sparkles,
  RotateCcw,
  Eye,
} from 'lucide-react';
import {
  GARMENT_SIZE_CODES,
  GARMENT_TYPE_LABELS,
  GarmentSizeCode,
  GarmentType,
  MerchandiseProductDTO,
  resolveMerchandiseSizePricing,
} from '@/lib/merchandise';
import { StorePricingState, validateThreeTierPriceHierarchy } from '@/lib/pricing';
import {
  createMerchandiseProductAction,
  updateMerchandiseProductAction,
} from '@/app/admin/actions';

export interface AdminMerchandiseOrderItem {
  id: string;
  quantity: number;
  price: number;
  retailMrp: number | null;
  baseSellingPrice: number | null;
  festivalSellingPrice: number | null;
  festivalPricingActive: boolean | null;
  customMerchandise: {
    id: string;
    garmentType: string;
    sizeCode: string;
    color: string;
    frontDesignUrl: string | null;
    backDesignUrl: string | null;
    frontPreviewUrl: string | null;
    backPreviewUrl: string | null;
    merchandise: {
      name: string;
      type: string;
      frontMockupUrl: string;
      backMockupUrl: string;
    };
  } | null;
}

export interface AdminMerchandiseOrder {
  id: string;
  orderNumber: string;
  createdAt: string;
  total: number;
  orderStatus: string;
  paymentMethod: string;
  paymentStatus: string;
  customerName: string;
  customerEmail: string;
  items: AdminMerchandiseOrderItem[];
}

interface EditableSizeRow {
  sizeCode: GarmentSizeCode;
  enabled: boolean;
  retailMrp: string;
  baseSellingPrice: string;
  festivalSellingPrice: string;
  stock: string;
}

interface EditableProductState {
  id: string;
  name: string;
  slug: string;
  type: GarmentType;
  description: string;
  active: boolean;
  frontMockupUrl: string;
  backMockupUrl: string;
  sizes: EditableSizeRow[];
}

function buildEditableProducts(products: MerchandiseProductDTO[]): EditableProductState[] {
  return products.map((p) => {
    const sizeMap = new Map(p.sizes.map((s) => [s.sizeCode, s]));
    const fallbackMrp = p.type === 'HOODIE' ? 1499 : 799;
    const fallbackBase = p.type === 'HOODIE' ? 999 : 499;
    const fallbackFestival = p.type === 'HOODIE' ? 799 : 399;

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      type: p.type,
      description: p.description,
      active: p.active,
      frontMockupUrl: p.frontMockupUrl,
      backMockupUrl: p.backMockupUrl,
      sizes: GARMENT_SIZE_CODES.map((code) => {
        const existing = sizeMap.get(code);
        return {
          sizeCode: code,
          enabled: existing ? existing.enabled : false,
          retailMrp: String(existing ? existing.retailMrp : fallbackMrp),
          baseSellingPrice: String(existing ? existing.baseSellingPrice : fallbackBase),
          festivalSellingPrice: String(
            existing ? existing.festivalSellingPrice : fallbackFestival
          ),
          stock: String(existing ? existing.stock : 50),
        };
      }),
    };
  });
}

export default function AdminMerchandiseManager({
  initialProducts,
  pricingConfig,
  orders,
}: {
  initialProducts: MerchandiseProductDTO[];
  pricingConfig: StorePricingState;
  orders: AdminMerchandiseOrder[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<'products' | 'orders'>('products');
  const [products, setProducts] = useState<EditableProductState[]>(() =>
    buildEditableProducts(initialProducts)
  );

  // Per-product save feedback
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    productId?: string;
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Create new merchandise item drawer
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<GarmentType>('HALF_SLEEVE_TSHIRT');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const isFestivalActive = pricingConfig.isFestivalPricingActive;

  const updateProductField = (
    productId: string,
    field: 'name' | 'description' | 'active' | 'frontMockupUrl' | 'backMockupUrl',
    value: string | boolean
  ) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, [field]: value } : p))
    );
  };

  const updateSizeField = (
    productId: string,
    sizeCode: GarmentSizeCode,
    field: keyof Omit<EditableSizeRow, 'sizeCode'>,
    value: string | boolean
  ) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        return {
          ...p,
          sizes: p.sizes.map((s) =>
            s.sizeCode === sizeCode ? { ...s, [field]: value } : s
          ),
        };
      })
    );
  };

  const copyFirstSizePricingToAll = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId || p.sizes.length === 0) return p;
        const source = p.sizes[0];
        return {
          ...p,
          sizes: p.sizes.map((s) => ({
            ...s,
            retailMrp: source.retailMrp,
            baseSellingPrice: source.baseSellingPrice,
            festivalSellingPrice: source.festivalSellingPrice,
          })),
        };
      })
    );
  };

  const handleMockupUpload = async (
    productId: string,
    side: 'front' | 'back',
    file: File
  ) => {
    const key = `${productId}-${side}`;
    setUploadingKey(key);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'merchandise-mockups');

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Failed to upload garment mockup image.');
      }

      updateProductField(
        productId,
        side === 'front' ? 'frontMockupUrl' : 'backMockupUrl',
        data.url
      );
      setFeedback({
        productId,
        type: 'success',
        text: `${side === 'front' ? 'Front' : 'Back'} mockup uploaded. Click "Save Changes" to apply.`,
      });
    } catch (err) {
      setFeedback({
        productId,
        type: 'error',
        text: err instanceof Error ? err.message : 'Mockup upload failed.',
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveProduct = async (product: EditableProductState) => {
    setFeedback(null);

    const parsedSizes: Array<{
      sizeCode: GarmentSizeCode;
      enabled: boolean;
      retailMrp: number;
      baseSellingPrice: number;
      festivalSellingPrice: number;
      stock: number;
    }> = [];

    for (const row of product.sizes) {
      const mrp = Number(row.retailMrp);
      const base = Number(row.baseSellingPrice);
      const festival = Number(row.festivalSellingPrice);
      const stock = Math.max(0, Math.floor(Number(row.stock)));

      const check = validateThreeTierPriceHierarchy(
        mrp,
        base,
        festival,
        `${product.name} — Size ${row.sizeCode}`
      );
      if (!check.valid) {
        setFeedback({
          productId: product.id,
          type: 'error',
          text: check.error || `Invalid price hierarchy for size ${row.sizeCode}.`,
        });
        return;
      }

      if (!Number.isFinite(stock) || stock < 0) {
        setFeedback({
          productId: product.id,
          type: 'error',
          text: `Invalid stock quantity for size ${row.sizeCode}.`,
        });
        return;
      }

      parsedSizes.push({
        sizeCode: row.sizeCode,
        enabled: row.enabled,
        retailMrp: check.normalized.retailMrp,
        baseSellingPrice: check.normalized.baseSellingPrice,
        festivalSellingPrice: check.normalized.festivalSellingPrice,
        stock,
      });
    }

    setSavingId(product.id);
    try {
      const result = await updateMerchandiseProductAction({
        id: product.id,
        name: product.name,
        description: product.description,
        active: product.active,
        frontMockupUrl: product.frontMockupUrl,
        backMockupUrl: product.backMockupUrl,
        sizes: parsedSizes,
      });

      if (result.error) {
        setFeedback({
          productId: product.id,
          type: 'error',
          text: result.error,
        });
      } else {
        setFeedback({
          productId: product.id,
          type: 'success',
          text: result.message || `${product.name} saved successfully.`,
        });
        startTransition(() => {
          router.refresh();
        });
      }
    } catch (err) {
      setFeedback({
        productId: product.id,
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save changes.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const res = await createMerchandiseProductAction({
        name: newName,
        type: newType,
        description: newDescription,
      });
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setNewName('');
        setNewDescription('');
        setShowCreateForm(false);
        setFeedback({
          type: 'success',
          text: res.message || 'Merchandise item created.',
        });
        startTransition(() => {
          router.refresh();
        });
        // Reload fresh catalog so the new item appears immediately
        const catalogRes = await fetch('/api/merchandise?includeInactive=1', {
          cache: 'no-store',
        }).catch(() => null);
        if (catalogRes && catalogRes.ok) {
          // Server refresh will populate full admin state; fall back to hard reload if needed
          window.location.reload();
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create merchandise product.',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Global Festival Pricing Synchronization Banner */}
      <div className="bg-[#111] border border-white/10 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
              isFestivalActive
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-white/5 border-white/10 text-neutral-400'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-white">
                Shared Store Pricing Mode:
              </span>
              <span
                className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${
                  isFestivalActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-neutral-800 border-white/10 text-neutral-300'
                }`}
              >
                {isFestivalActive
                  ? `${pricingConfig.festivalLabel} ACTIVE`
                  : 'NORMAL BASE PRICING ACTIVE'}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Merchandise automatically uses the same global Festival Pricing switch as Posters &amp; Custom Posters.
              When Festival Pricing is OFF, customers are charged the <strong className="text-white">Base Selling Price</strong>;
              when ON, they are charged the <strong className="text-white">Festival Selling Price</strong>.
            </p>
          </div>
        </div>
        <Link
          href="/admin/pricing"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-white shrink-0 transition-colors"
        >
          <Sliders className="w-3.5 h-3.5 text-[#C1121F]" />
          Manage Global Switch
        </Link>
      </div>

      {/* Navigation Tabs + Add Merchandise Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors ${
              activeTab === 'products'
                ? 'bg-[#C1121F] text-white'
                : 'bg-[#111] text-neutral-400 hover:text-white border border-white/10'
            }`}
          >
            <Shirt className="w-4 h-4" />
            Garments &amp; Pricing ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#C1121F] text-white'
                : 'bg-[#111] text-neutral-400 hover:text-white border border-white/10'
            }`}
          >
            <Package className="w-4 h-4" />
            Merchandise Orders ({orders.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/merchandise"
            target="_blank"
            className="px-3.5 py-2 rounded-lg bg-[#111] hover:bg-white/5 border border-white/10 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview Studio
          </Link>
          {activeTab === 'products' && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="px-3.5 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {showCreateForm ? 'Close Form' : 'Add Garment Variant'}
            </button>
          )}
        </div>
      </div>

      {/* Global Feedback Banner (when not tied to a single product card) */}
      {feedback && !feedback.productId && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: PRODUCTS, MOCKUPS & THREE-TIER PRICING */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          {/* Collapsible Create Form */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateProduct}
              className="bg-[#111] border border-white/15 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  Add New Plain Black Merchandise Item
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                  Strictly Half Sleeve T-Shirt or Hoodie
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Garment Category
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as GarmentType)}
                    className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C1121F]"
                  >
                    <option value="HALF_SLEEVE_TSHIRT">Half Sleeve T-Shirt (Plain Black)</option>
                    <option value="HOODIE">Hoodie (Plain Black)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Oversized Plain Black Half Sleeve T-Shirt"
                    className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C1121F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Describe fabric weight (GSM), fit, and print quality..."
                  className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C1121F]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 rounded-lg border border-white/10 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 rounded-lg bg-[#C1121F] hover:bg-[#a30f1a] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Create with S–XXXL Sizes
                </button>
              </div>
            </form>
          )}

          {/* Merchandise Product Cards */}
          {products.map((product) => {
            const isSaving = savingId === product.id;
            const defaultFront =
              product.type === 'HOODIE'
                ? '/mockups/black-hoodie-front.jpg'
                : '/mockups/black-tshirt-front.jpg';
            const defaultBack =
              product.type === 'HOODIE'
                ? '/mockups/black-hoodie-back.jpg'
                : '/mockups/black-tshirt-back.jpg';

            return (
              <div
                key={product.id}
                className="bg-[#111] border border-white/10 rounded-xl overflow-hidden"
              >
                {/* Product Header */}
                <div className="p-5 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-black/30">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded bg-[#C1121F]/15 border border-[#C1121F]/30 text-[#C1121F] text-[10px] font-black uppercase tracking-widest">
                        {GARMENT_TYPE_LABELS[product.type]}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-neutral-300 text-[10px] font-bold uppercase tracking-wider">
                        Color: Plain Black
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500">
                        slug: {product.slug}
                      </span>
                    </div>
                    <h2 className="text-lg font-black uppercase tracking-tight text-white">
                      {product.name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-lg bg-black border border-white/10">
                      <input
                        type="checkbox"
                        checked={product.active}
                        onChange={(e) =>
                          updateProductField(product.id, 'active', e.target.checked)
                        }
                        className="accent-[#C1121F] w-4 h-4"
                      />
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          product.active ? 'text-emerald-400' : 'text-neutral-500'
                        }`}
                      >
                        {product.active ? 'Active on Storefront' : 'Disabled'}
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={isSaving || isPending}
                      onClick={() => handleSaveProduct(product)}
                      className="px-5 py-2 rounded-lg bg-[#C1121F] hover:bg-[#a30f1a] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Save Changes
                    </button>
                  </div>
                </div>

                {/* Card Feedback */}
                {feedback && feedback.productId === product.id && (
                  <div
                    className={`mx-5 mt-4 p-3 rounded-lg border text-xs font-bold flex items-center gap-2 ${
                      feedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}
                  >
                    {feedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="p-5 space-y-6">
                  {/* Product Metadata + Mockup Management */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    {/* Name & Description */}
                    <div className="xl:col-span-5 space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          value={product.name}
                          onChange={(e) =>
                            updateProductField(product.id, 'name', e.target.value)
                          }
                          className="w-full bg-black border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C1121F]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                          Description
                        </label>
                        <textarea
                          rows={4}
                          value={product.description}
                          onChange={(e) =>
                            updateProductField(product.id, 'description', e.target.value)
                          }
                          className="w-full bg-black border border-white/10 rounded-lg px-3 py-2 text-xs text-neutral-200 leading-relaxed focus:outline-none focus:border-[#C1121F]"
                        />
                      </div>
                    </div>

                    {/* Front & Back Plain Black Mockups */}
                    <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {(['front', 'back'] as const).map((side) => {
                        const url =
                          side === 'front' ? product.frontMockupUrl : product.backMockupUrl;
                        const defaultUrl = side === 'front' ? defaultFront : defaultBack;
                        const isUploading = uploadingKey === `${product.id}-${side}`;

                        return (
                          <div
                            key={side}
                            className="bg-black/60 border border-white/10 rounded-xl p-3.5 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-black uppercase tracking-wider text-white">
                                {side === 'front' ? 'Front View Mockup' : 'Back View Mockup'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateProductField(
                                    product.id,
                                    side === 'front' ? 'frontMockupUrl' : 'backMockupUrl',
                                    defaultUrl
                                  )
                                }
                                title="Reset to default studio mockup"
                                className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Default
                              </button>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="w-20 h-20 rounded-lg bg-[#111116] border border-white/10 overflow-hidden shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt={`${product.name} ${side} mockup`}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="flex-1 min-w-0 space-y-2">
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer transition-colors">
                                  {isUploading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5 text-[#C1121F]" />
                                  )}
                                  {isUploading ? 'Uploading...' : 'Upload Image'}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleMockupUpload(product.id, side, f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={url}
                                  onChange={(e) =>
                                    updateProductField(
                                      product.id,
                                      side === 'front' ? 'frontMockupUrl' : 'backMockupUrl',
                                      e.target.value
                                    )
                                  }
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-neutral-300 focus:outline-none focus:border-[#C1121F]"
                                  placeholder="/mockups/..."
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Three-Tier Size Pricing & Stock Matrix */}
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-wider text-white">
                          Sizes (S – XXXL), Stock &amp; Three-Tier Pricing
                        </h3>
                        <p className="text-[11px] text-neutral-400">
                          Hierarchy enforced: Retail MRP &ge; Base Selling Price &ge; Festival Selling Price &gt; ₹0.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyFirstSizePricingToAll(product.id)}
                        className="text-[11px] font-bold uppercase tracking-wider text-neutral-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 self-start sm:self-auto"
                      >
                        Copy Size S Prices to All Sizes
                      </button>
                    </div>

                    <div className="overflow-x-auto border border-white/10 rounded-xl">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-black/70 border-b border-white/10 text-[10px] font-black uppercase tracking-wider text-neutral-400">
                            <th className="py-2.5 px-3">Enabled</th>
                            <th className="py-2.5 px-3">Size</th>
                            <th className="py-2.5 px-3">Retail MRP (₹)</th>
                            <th className="py-2.5 px-3">
                              Base Selling Price (₹)
                              {!isFestivalActive && (
                                <span className="ml-1.5 text-[9px] text-emerald-400">LIVE</span>
                              )}
                            </th>
                            <th className="py-2.5 px-3">
                              Festival Selling Price (₹)
                              {isFestivalActive && (
                                <span className="ml-1.5 text-[9px] text-emerald-400">LIVE</span>
                              )}
                            </th>
                            <th className="py-2.5 px-3">Stock</th>
                            <th className="py-2.5 px-3 text-right">Customer Sees</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-xs">
                          {product.sizes.map((row) => {
                            const mrpNum = Number(row.retailMrp) || 0;
                            const baseNum = Number(row.baseSellingPrice) || 0;
                            const festNum = Number(row.festivalSellingPrice) || 0;
                            const resolved =
                              mrpNum > 0 && baseNum > 0 && festNum > 0
                                ? resolveMerchandiseSizePricing(
                                    {
                                      sizeCode: row.sizeCode,
                                      retailMrp: mrpNum,
                                      baseSellingPrice: baseNum,
                                      festivalSellingPrice: festNum,
                                    },
                                    isFestivalActive
                                  )
                                : null;

                            return (
                              <tr
                                key={row.sizeCode}
                                className={
                                  row.enabled ? 'bg-transparent' : 'bg-black/40 opacity-60'
                                }
                              >
                                <td className="py-2.5 px-3">
                                  <input
                                    type="checkbox"
                                    checked={row.enabled}
                                    onChange={(e) =>
                                      updateSizeField(
                                        product.id,
                                        row.sizeCode,
                                        'enabled',
                                        e.target.checked
                                      )
                                    }
                                    className="accent-[#C1121F] w-4 h-4 cursor-pointer"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="inline-flex items-center justify-center min-w-[42px] px-2 py-0.5 rounded bg-white/5 border border-white/10 font-black text-white">
                                    {row.sizeCode}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={row.retailMrp}
                                    onChange={(e) =>
                                      updateSizeField(
                                        product.id,
                                        row.sizeCode,
                                        'retailMrp',
                                        e.target.value
                                      )
                                    }
                                    className="w-24 bg-black border border-white/10 rounded px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-[#C1121F]"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={row.baseSellingPrice}
                                    onChange={(e) =>
                                      updateSizeField(
                                        product.id,
                                        row.sizeCode,
                                        'baseSellingPrice',
                                        e.target.value
                                      )
                                    }
                                    className={`w-24 bg-black rounded px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none ${
                                      !isFestivalActive
                                        ? 'border border-emerald-500/40 focus:border-emerald-400'
                                        : 'border border-white/10 focus:border-[#C1121F]'
                                    }`}
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={row.festivalSellingPrice}
                                    onChange={(e) =>
                                      updateSizeField(
                                        product.id,
                                        row.sizeCode,
                                        'festivalSellingPrice',
                                        e.target.value
                                      )
                                    }
                                    className={`w-24 bg-black rounded px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none ${
                                      isFestivalActive
                                        ? 'border border-emerald-500/40 focus:border-emerald-400'
                                        : 'border border-white/10 focus:border-[#C1121F]'
                                    }`}
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    value={row.stock}
                                    onChange={(e) =>
                                      updateSizeField(
                                        product.id,
                                        row.sizeCode,
                                        'stock',
                                        e.target.value
                                      )
                                    }
                                    className="w-20 bg-black border border-white/10 rounded px-2.5 py-1.5 text-white font-mono text-xs focus:outline-none focus:border-[#C1121F]"
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  {resolved ? (
                                    <div className="inline-flex items-center gap-2">
                                      <span className="font-black text-white">
                                        ₹{resolved.effectivePrice}
                                      </span>
                                      {resolved.retailMrp > resolved.effectivePrice && (
                                        <span className="text-[10px] text-neutral-500 line-through">
                                          ₹{resolved.retailMrp}
                                        </span>
                                      )}
                                      {resolved.mrpDiscountPercentage > 0 && (
                                        <span className="text-[10px] font-bold text-emerald-400">
                                          {resolved.mrpDiscountPercentage}% OFF
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-neutral-500">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: MERCHANDISE ORDERS & CUSTOMER UPLOADED DESIGNS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-[#111] border border-white/10 rounded-xl p-10 text-center space-y-2">
              <Shirt className="w-8 h-8 text-neutral-600 mx-auto" />
              <p className="text-sm font-bold text-white uppercase tracking-wider">
                No Custom Merchandise Orders Yet
              </p>
              <p className="text-xs text-neutral-400">
                When customers place orders for Custom T-Shirts or Hoodies, their orders, composite previews, and original Front &amp; Back artwork files will appear here.
              </p>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="bg-[#111] border border-white/10 rounded-xl overflow-hidden"
              >
                <div className="p-4 bg-black/40 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="text-sm font-black uppercase tracking-wider text-white hover:text-[#C1121F] transition-colors"
                      >
                        #{order.orderNumber}
                      </Link>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold uppercase text-neutral-300">
                        {order.paymentMethod} · {order.paymentStatus}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#C1121F]/15 border border-[#C1121F]/30 text-[10px] font-bold uppercase text-[#C1121F]">
                        {order.orderStatus}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      {order.customerName} ({order.customerEmail}) ·{' '}
                      {new Date(order.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
                        Order Total
                      </p>
                      <p className="text-sm font-black text-white">₹{order.total}</p>
                    </div>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-white inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Order Details
                    </Link>
                  </div>
                </div>

                <div className="divide-y divide-white/5">
                  {order.items.map((item) => {
                    const cm = item.customMerchandise;
                    if (!cm) return null;

                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        {/* Composite Previews + Garment Details */}
                        <div className="flex items-start gap-4">
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={cm.frontPreviewUrl || cm.merchandise.frontMockupUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Front Composite Preview"
                              className="w-16 h-16 rounded-lg bg-[#111116] border border-white/10 overflow-hidden block hover:border-[#C1121F] transition-colors"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={cm.frontPreviewUrl || cm.merchandise.frontMockupUrl}
                                alt="Front preview"
                                className="w-full h-full object-contain"
                              />
                            </a>
                            <a
                              href={cm.backPreviewUrl || cm.merchandise.backMockupUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Back Composite Preview"
                              className="w-16 h-16 rounded-lg bg-[#111116] border border-white/10 overflow-hidden block hover:border-[#C1121F] transition-colors"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={cm.backPreviewUrl || cm.merchandise.backMockupUrl}
                                alt="Back preview"
                                className="w-full h-full object-contain"
                              />
                            </a>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-white">
                                {cm.merchandise.name}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold uppercase text-neutral-300">
                                Size {cm.sizeCode}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold uppercase text-neutral-300">
                                {cm.color}
                              </span>
                              <span className="text-xs font-bold text-neutral-400">
                                Qty: {item.quantity}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 flex-wrap text-xs">
                              <span className="font-bold text-white">
                                Unit Price: ₹{item.price}
                              </span>
                              {item.retailMrp && item.retailMrp > item.price && (
                                <span className="text-neutral-500 line-through">
                                  MRP ₹{item.retailMrp}
                                </span>
                              )}
                              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Mode:{' '}
                                {item.festivalPricingActive
                                  ? 'Festival Pricing'
                                  : 'Normal Base Pricing'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Original Customer Uploaded Artwork Downloads */}
                        <div className="flex flex-wrap items-center gap-2">
                          {cm.frontDesignUrl ? (
                            <a
                              href={cm.frontDesignUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className="px-3 py-1.5 rounded-lg bg-[#C1121F] hover:bg-[#a30f1a] text-white text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Original Front Design
                            </a>
                          ) : (
                            <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] font-bold text-neutral-500">
                              Front: Plain Black
                            </span>
                          )}

                          {cm.backDesignUrl ? (
                            <a
                              href={cm.backDesignUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Original Back Design
                            </a>
                          ) : (
                            <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] font-bold text-neutral-500">
                              Back: Plain Black
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
