/**
 * @file Storefront.tsx
 * @description Public customer-facing online store. The poster homepage and
 * the product shop share one cart/checkout state so navigation never loses
 * the customer's selections.
 */

import type { FC } from "react";
import { isWhatsappOnlyProduct } from "../domain/fixedScheduleCampaignDomain";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCatalogStore } from "../store/catalogStore";
import { useSettingsStore } from "../store/settingsStore";
import {
  filterCatalogProducts,
  getAvailableCategories,
  getAvailableSubCategories,
  getDisplayPriceIdr,
  type CatalogCategoryFilter,
  type CatalogSubCategoryFilter,
} from "../domain/catalogDomain";
import { StorefrontShopFilters } from "../components/storefront/StorefrontShopFilters";
import { StorefrontCategoryHero } from "../components/storefront/StorefrontCategoryHero";
import type { CartLine } from "../components/storefront/CartDrawer";
import { CartDrawerContainer } from "../components/storefront/CartDrawerContainer";
import { StorefrontHeader } from "../components/storefront/StorefrontHeader";
import { StorefrontNavigationDrawer } from "../components/storefront/StorefrontNavigationDrawer";
import { StorefrontSearchPanel } from "../components/storefront/StorefrontSearchPanel";
import { StorefrontFooter } from "../components/storefront/StorefrontFooter";
import { StorefrontProductGrid, StorefrontProductRail } from "../components/storefront/StorefrontProductCollections";
import { StorefrontMiniCart } from "../components/storefront/StorefrontMiniCart";
import { StorefrontContainer } from "../components/storefront/StorefrontContainer";
import type { CatalogVariant } from "../store/catalogStoreTypes";
import { toast } from "../hooks/use-toast";
import { useScrollThresholdCartBar } from "../hooks/useScrollThresholdCartBar";
import { useElementInViewport } from "../hooks/useElementInViewport";
import { fetchFlowerOfTheMonth } from "../data/flowerOfTheMonth";
import { FlowerOfTheMonthBanner } from "../components/storefront/FlowerOfTheMonthBanner";
import { pickHighlightedProducts, type MonthlyHighlight } from "../domain/monthlyHighlightDomain";
import { StorefrontHome } from "./StorefrontHome";
import { StorefrontProductDetailPage } from "./StorefrontProductDetailPage";
import { StorefrontCategoriesPage } from "./StorefrontCategoriesPage";
import { trackAddToCart } from "../lib/metaPixel";
import { useStorefrontSalesSettings } from "../hooks/useStorefrontSalesSettings";
import { applyStorefrontSalesSettings, getSingleOccasionOnSale } from "../domain/storefrontSalesDomain";
import { SeasonalSnow } from "../components/storefront/SeasonalSnow";
import { SeasonalLookbook, getSeasonalLookbookShots } from "../components/storefront/SeasonalLookbook";
import { getCuratedLookbookShots } from "../components/storefront/seasonalLookbookAssets";
import { projectStorefrontCatalog } from "../domain/storefrontCatalogProjectionDomain";
import {
  STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE,
  getNextStorefrontVisibleCount,
} from "../domain/storefrontProductDiscoveryDomain";

const currencyFormatter = new Intl.NumberFormat("id-ID");

type StorefrontRoute = "home" | "categories" | "shop" | "product";

interface StorefrontShopHistoryContext {
  query?: string;
  categoryFilter?: CatalogCategoryFilter;
  subCategoryFilter?: CatalogSubCategoryFilter;
  visibleProductCount?: number;
  scrollY?: number;
}

const readProductIdFromPath = (): string | null => {
  const normalizedPath = window.location.pathname.replace(/\/+$/, "");
  const match = normalizedPath.match(/\/shop\/product\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
};

const readRoute = (): StorefrontRoute => {
  if (readProductIdFromPath()) return "product";
  const normalizedPath = window.location.pathname.replace(/\/+$/, "");
  if (normalizedPath.endsWith("/categories")) return "categories";
  return normalizedPath.endsWith("/shop") ? "shop" : "home";
};

const readRequestedOccasion = (): string | null =>
  new URLSearchParams(window.location.search).get("occasion");
const readRequestedArrangement = (): string | null =>
  new URLSearchParams(window.location.search).get("arrangement");
const readRequestedCollection = (): string | null =>
  new URLSearchParams(window.location.search).get("collection");

const buildProductUrl = (productId: string): string =>
  `/shop/product/${encodeURIComponent(productId)}`;

const buildShopUrl = (
  occasion: CatalogCategoryFilter = "all",
  arrangement = "all",
  collection = "all",
): string => {
  const params = new URLSearchParams();
  if (occasion !== "all") params.set("occasion", occasion);
  if (arrangement !== "all") params.set("arrangement", arrangement);
  if (collection !== "all") params.set("collection", collection);
  const query = params.toString();
  return query ? `/shop?${query}` : "/shop";
};

export const StorefrontPage: FC = () => {
  const products = useCatalogStore((state) => state.products);
  const sizeGuideTemplates = useCatalogStore((state) => state.sizeGuideTemplates);
  const sizeGuideTargets = useCatalogStore((state) => state.sizeGuideTargets);
  const categories = useCatalogStore((state) => state.categories);
  const storeProfile = useSettingsStore((state) => state.storeProfile);

  const salesSettings = useStorefrontSalesSettings();
  const salesView = useMemo(() => {
    const projected = projectStorefrontCatalog(products, sizeGuideTemplates, sizeGuideTargets);
    // Until the Owner's sales toggles load, show nothing rather than flash hidden products.
    if (!salesSettings) return { products: [], occasionNames: [] };
    return applyStorefrontSalesSettings(projected, categories, salesSettings);
  }, [categories, products, salesSettings, sizeGuideTargets, sizeGuideTemplates]);
  const storefrontProducts = salesView.products;
  const salesLoading = salesSettings === null;
  const seasonalOccasionNames = useMemo(() => {
    const ids = new Set(salesSettings?.seasonalOccasionIds ?? []);
    return new Set(categories.filter((category) => ids.has(category.id)).map((category) => category.name.trim().toLowerCase()));
  }, [categories, salesSettings]);
  const isSeasonalOccasion = useCallback(
    (name: string | undefined | null) => Boolean(name) && seasonalOccasionNames.has(String(name).trim().toLowerCase()),
    [seasonalOccasionNames],
  );
  const singleOccasionOnSale = getSingleOccasionOnSale(salesView);

  const categoryNames = useMemo(
    () => categories.map((category) => category.name),
    [categories],
  );

  const [route, setRoute] = useState<StorefrontRoute>(() => readRoute());
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategoryFilter>(
    () => {
      const requestedOccasion = readRequestedOccasion();
      return requestedOccasion && categoryNames.includes(requestedOccasion)
        ? requestedOccasion
        : "all";
    },
  );
  const [subCategoryFilter, setSubCategoryFilter] =
    useState<CatalogSubCategoryFilter>("all");
  const [arrangementFilter, setArrangementFilter] = useState<string>(() => readRequestedArrangement() ?? "all");
  const [collectionFilter, setCollectionFilter] = useState<string>(() => readRequestedCollection() ?? "all");
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [lastOrderNumber, setLastOrderNumber] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    () => readProductIdFromPath(),
  );
  const [shopScrollY, setShopScrollY] = useState(0);
  const [visibleProductCount, setVisibleProductCount] = useState(
    STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE,
  );
  const [monthlyHighlight, setMonthlyHighlight] = useState<MonthlyHighlight | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const shopFooterRef = useRef<HTMLDivElement>(null);

  const selectedProduct = useMemo(
    () =>
      storefrontProducts.find((product) => product.productId === selectedProductId) ??
      null,
    [storefrontProducts, selectedProductId],
  );

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    const selectedOccasions = selectedProduct.occasionTags ?? [];
    return storefrontProducts
      .filter(
        (product) =>
          product.id !== selectedProduct.id &&
          (product.occasionTags ?? []).some((occasion) =>
            selectedOccasions.includes(occasion),
          ),
      )
      .slice(0, 4);
  }, [storefrontProducts, selectedProduct]);

  const availableCategories = useMemo(
    () => getAvailableCategories(storefrontProducts, salesView.occasionNames),
    [storefrontProducts, salesView.occasionNames],
  );
  const availableSubCategories = useMemo(
    () => getAvailableSubCategories(storefrontProducts, categoryFilter),
    [storefrontProducts, categoryFilter],
  );
  const filteredProducts = useMemo(() => {
    const base = filterCatalogProducts(storefrontProducts, {
      category: categoryFilter,
      subCategory: subCategoryFilter,
      query,
    });
    return base.filter((product) => {
      if (arrangementFilter !== "all" && product.productType !== arrangementFilter) return false;
      if (collectionFilter !== "all" && product.collectionSeries !== collectionFilter) return false;
      return true;
    });
  }, [storefrontProducts, categoryFilter, subCategoryFilter, arrangementFilter, collectionFilter, query]);

  useEffect(() => {
    let cancelled = false;
    void fetchFlowerOfTheMonth().then((highlight) => {
      if (!cancelled) setMonthlyHighlight(highlight);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // This month's hand-picked products, in the chosen order.
  const monthPickProducts = useMemo(
    () => (monthlyHighlight ? pickHighlightedProducts(storefrontProducts, monthlyHighlight.productIds) : []),
    [monthlyHighlight, storefrontProducts],
  );
  // There is a single Flower of the Month; the banner belongs to the unfiltered shop.
  const monthPickProduct = monthPickProducts[0] ?? null
  const monthPickIds = useMemo(
    () => new Set(monthPickProduct ? [monthPickProduct.id] : []),
    [monthPickProduct],
  );
  const showMonthPick =
    monthPickProduct !== null &&
    categoryFilter === "all" &&
    subCategoryFilter === "all" &&
    arrangementFilter === "all" &&
    collectionFilter === "all" &&
    query.trim() === "";

  // Seasonal range (e.g. Christmas): a lookbook replaces Featured Products, and it snows.
  const seasonalShop =
    categoryFilter !== "all" &&
    isSeasonalOccasion(categoryFilter) &&
    arrangementFilter === "all" &&
    collectionFilter === "all" &&
    query.trim() === "";
  const lookbookShots = useMemo(
    () => {
      if (!seasonalShop) return [];
      const curated = getCuratedLookbookShots(categoryFilter);
      if (!curated) return getSeasonalLookbookShots(filteredProducts);
      // Only link to products that are on sale; other photos open the product list.
      const onSale = new Set(filteredProducts.map((product) => product.productId));
      return curated.map((shot) => (shot.productId && onSale.has(shot.productId) ? shot : { ...shot, productId: "" }));
    },
    [categoryFilter, filteredProducts, seasonalShop],
  );

  const featuredProducts = useMemo(() => {
    if (seasonalShop) return [];
    const candidates = showMonthPick
      ? filteredProducts.filter((product) => !monthPickIds.has(product.id))
      : filteredProducts;
    const markedFeatured = candidates.filter((product) => product.isFeatured);
    return (markedFeatured.length > 0 ? markedFeatured : candidates).slice(0, 6);
  }, [filteredProducts, monthPickIds, seasonalShop, showMonthPick]);

  const regularProducts = useMemo(() => {
    const featuredIds = new Set(featuredProducts.map((product) => product.id));
    return filteredProducts.filter(
      (product) => !featuredIds.has(product.id) && !(showMonthPick && monthPickIds.has(product.id)),
    );
  }, [filteredProducts, featuredProducts, monthPickIds, showMonthPick]);

  const gridProducts = regularProducts.length > 0 ? regularProducts : filteredProducts;
  const visibleGridProducts = gridProducts.slice(0, visibleProductCount);
  const hasMoreGridProducts = visibleGridProducts.length < gridProducts.length;

  const searchResultCount = useMemo(
    () =>
      filterCatalogProducts(storefrontProducts, {
        category: "all",
        subCategory: "all",
        query: searchDraft,
      }).length,
    [storefrontProducts, searchDraft],
  );

  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotalIdr = cartLines.reduce(
    (sum, line) => sum + line.unitPriceIdr * line.quantity,
    0,
  );
  const shopFooterInViewport = useElementInViewport({
    enabled: route === "shop" && cartCount > 0,
    targetRef: shopFooterRef,
  });
  const shopCartBarVisible = useScrollThresholdCartBar({
    enabled: route === "shop" && cartCount > 0,
    resetKey: route,
    revealThresholdVh: 0.25,
    blocked: shopFooterInViewport,
    revealKey: cartCount,
  });

  const navigateHome = useCallback(() => {
    setIsMenuOpen(false);
    setIsSearchOpen(false);
    window.history.pushState({}, "", "/");
    setRoute("home");
    setSelectedProductId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateCategories = useCallback(() => {
    setIsMenuOpen(false);
    setIsSearchOpen(false);
    setSelectedProductId(null);
    window.history.pushState({}, "", "/categories");
    setRoute("categories");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateShopByArrangement = useCallback((arrangement: string) => {
    setIsMenuOpen(false);
    setIsSearchOpen(false);
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setArrangementFilter(arrangement);
    setCollectionFilter("all");
    setQuery("");
    setSelectedProductId(null);
    setVisibleProductCount(STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE);
    window.history.pushState({}, "", buildShopUrl("all", arrangement, "all"));
    setRoute("shop");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateShopByCollection = useCallback((collection: string) => {
    setIsMenuOpen(false);
    setIsSearchOpen(false);
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setArrangementFilter("all");
    setCollectionFilter(collection);
    setQuery("");
    setSelectedProductId(null);
    setVisibleProductCount(STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE);
    window.history.pushState({}, "", buildShopUrl("all", "all", collection));
    setRoute("shop");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateShop = useCallback(
    (category: CatalogCategoryFilter = "all") => {
      setIsMenuOpen(false);
      setIsSearchOpen(false);
      setCategoryFilter(category);
      setSubCategoryFilter("all");
      setArrangementFilter("all");
      setCollectionFilter("all");
      setQuery("");
      setSelectedProductId(null);
      setVisibleProductCount(STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE);
      window.history.pushState({}, "", buildShopUrl(category, "all", "all"));
      setRoute("shop");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [],
  );

  const handleOpenCart = useCallback(() => {
    setIsMenuOpen(false);
    setIsSearchOpen(false);
    setIsCartOpen(true);
  }, []);

  const handleOpenSearch = useCallback(() => {
    setIsMenuOpen(false);
    setSearchDraft(route === "shop" ? query : "");
    setIsSearchOpen(true);
  }, [query, route]);

  const handleToggleMenu = useCallback(() => {
    setIsSearchOpen(false);
    setIsMenuOpen((open) => !open);
  }, []);

  const handleSearchDraftChange = useCallback((value: string) => {
    setSearchDraft(value);
  }, []);

  const handleSearchSubmit = useCallback(() => {
    const nextQuery = searchDraft.trim();
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setArrangementFilter("all");
    setCollectionFilter("all");
    setQuery(nextQuery);
    setSelectedProductId(null);
    setVisibleProductCount(STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE);
    setIsSearchOpen(false);
    window.history.pushState(
      {
        storefrontShop: {
          query: nextQuery,
          categoryFilter: "all",
          subCategoryFilter: "all",
          visibleProductCount: STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE,
          scrollY: 0,
        },
      },
      "",
      "/shop",
    );
    setRoute("shop");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [searchDraft]);

  const navigateProduct = useCallback(
    (catalogProductId: string) => {
      const product = storefrontProducts.find((item) => item.id === catalogProductId);
      if (!product) return;

      const scrollY = window.scrollY;
      setShopScrollY(scrollY);
      window.history.replaceState(
        {
          ...(window.history.state ?? {}),
          storefrontShop: {
            query,
            categoryFilter,
            subCategoryFilter,
            visibleProductCount,
            scrollY,
          },
        },
        "",
        window.location.href,
      );
      window.history.pushState({}, "", buildProductUrl(product.productId));
      setSelectedProductId(product.productId);
      setRoute("product");
      window.scrollTo({ top: 0 });
    },
    [categoryFilter, storefrontProducts, query, subCategoryFilter, visibleProductCount],
  );

  const navigateBackToShop = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    navigateShop(categoryFilter);
  }, [categoryFilter, navigateShop]);


  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      setIsMenuOpen(false);
      setIsSearchOpen(false);
      const nextRoute = readRoute();
      setRoute(nextRoute);

      if (nextRoute === "product") {
        setSelectedProductId(readProductIdFromPath());
        window.scrollTo({ top: 0 });
        return;
      }

      setSelectedProductId(null);
      if (nextRoute === "shop") {
        const savedContext = event.state?.storefrontShop as
          | StorefrontShopHistoryContext
          | undefined;
        const requestedOccasion = readRequestedOccasion();
        const requestedArrangement = readRequestedArrangement();
        const requestedCollection = readRequestedCollection();
        const restoredCategory =
          savedContext?.categoryFilter &&
          availableCategories.includes(savedContext.categoryFilter)
            ? savedContext.categoryFilter
            : requestedOccasion &&
                availableCategories.includes(requestedOccasion)
              ? requestedOccasion
              : "all";

        setCategoryFilter(restoredCategory);
        setSubCategoryFilter(savedContext?.subCategoryFilter ?? "all");
        setArrangementFilter(requestedArrangement ?? "all");
        setCollectionFilter(requestedCollection ?? "all");
        setQuery(savedContext?.query ?? "");
        setVisibleProductCount(
          savedContext?.visibleProductCount ?? STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE,
        );
        const targetScroll = savedContext?.scrollY ?? shopScrollY;
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() =>
            window.scrollTo({ top: targetScroll }),
          ),
        );
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [availableCategories, shopScrollY]);

  const handleSubCategoryFilterChange = useCallback(
    (nextSubCategory: CatalogSubCategoryFilter) => {
      setSubCategoryFilter(nextSubCategory);
      setVisibleProductCount(STOREFRONT_INITIAL_PRODUCT_BATCH_SIZE);
    },
    [],
  );

  const handleLoadMoreProducts = useCallback(() => {
    const nextVisibleCount = getNextStorefrontVisibleCount(
      visibleProductCount,
      gridProducts.length,
    );
    setVisibleProductCount(nextVisibleCount);
    window.history.replaceState(
      {
        ...(window.history.state ?? {}),
        storefrontShop: {
          query,
          categoryFilter,
          subCategoryFilter,
          visibleProductCount: nextVisibleCount,
          scrollY: window.scrollY,
        },
      },
      "",
      window.location.href,
    );
  }, [
    categoryFilter,
    gridProducts.length,
    query,
    subCategoryFilter,
    visibleProductCount,
  ]);

  useEffect(() => {
    if (!isMenuOpen && !isSearchOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsMenuOpen(false);
      setIsSearchOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen, isSearchOpen]);

  const handleAddToCart = (
    productId: string,
    quantity = 1,
    variant?: CatalogVariant,
  ) => {
    const product = storefrontProducts.find((item) => item.id === productId);
    if (!product) return;
    // Fresh Mother's Day flowers etc. are ordered on WhatsApp, never through the cart.
    if (isWhatsappOnlyProduct(product)) return;

    const resolvedVariant = variant
      ? product.variants.find((item) => item.id === variant.id)
      : undefined;
    if (variant && !resolvedVariant) {
      toast({ description: "This product option is no longer available." });
      return;
    }

    let requestedQuantity = quantity;
    if (typeof product.stockQty === "number") {
      const inCart = cartLines
        .filter((line) => line.productId === productId)
        .reduce((sum, line) => sum + line.quantity, 0);
      const available = product.stockQty - inCart;
      if (available <= 0) {
        toast({ description: product.stockQty <= 0 ? "This product is sold out." : "You already have all remaining stock in your cart." });
        return;
      }
      if (requestedQuantity > available) {
        requestedQuantity = available;
        toast({ description: "Quantity adjusted to the remaining stock." });
      }
    }

    const lineId = resolvedVariant ? `${productId}__${resolvedVariant.id}` : productId;
    const unitPriceIdr = resolvedVariant?.price ?? getDisplayPriceIdr(product);
    const name = resolvedVariant ? `${product.name} (${resolvedVariant.size})` : product.name;

    setCartLines((previous) => {
      const existing = previous.find((line) => line.lineId === lineId);
      if (existing) {
        return previous.map((line) =>
          line.lineId === lineId
            ? { ...line, quantity: line.quantity + requestedQuantity }
            : line,
        );
      }
      return [
        ...previous,
        {
          lineId,
          productId,
          variantId: resolvedVariant?.id,
          name,
          unitPriceIdr,
          quantity: requestedQuantity,
        },
      ];
    });
    trackAddToCart(
      {
        id: product.productId,
        name,
        category: product.category,
        occasionTags: product.occasionTags,
        productType: product.productType,
        priceIdr: unitPriceIdr,
      },
      requestedQuantity,
    );
    setLastOrderNumber(null);
    if (!isCartOpen) {
      toast({ description: `Added ${name} to cart.` });
    }
  };

  const handleLineQuantityChange = (lineId: string, delta: number) => {
    if (delta > 0) {
      const line = cartLines.find((item) => item.lineId === lineId);
      const product = line ? storefrontProducts.find((item) => item.id === line.productId) : undefined;
      if (product && typeof product.stockQty === "number") {
        const inCart = cartLines
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (inCart + delta > product.stockQty) {
          toast({ description: "You already have all remaining stock in your cart." });
          return;
        }
      }
    }
    setCartLines((previous) =>
      previous
        .map((line) =>
          line.lineId === lineId
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const handleOrderPlaced = (orderNumber: string) => {
    setCartLines([]);
    setLastOrderNumber(orderNumber);
  };

  return (
    <div
      className={`storefront-font min-h-screen ${
        route === "categories" || route === "product" ? "storefront-font--footer-bleed" : ""
      }`}
      data-no-translate
    >
      {route === "home" ? (
        <StorefrontHome
          cartCount={cartCount}
          onOpenCart={handleOpenCart}
          onOpenCategories={
            singleOccasionOnSale
              ? () => navigateShop(singleOccasionOnSale)
              : navigateCategories
          }
          onOpenHome={navigateHome}
          onOpenSearch={handleOpenSearch}
          onToggleMenu={handleToggleMenu}
          menuOpen={isMenuOpen}
        />
      ) : route === "categories" ? (
        <StorefrontCategoriesPage
          products={storefrontProducts}
          occasionNames={salesView.occasionNames}
          cartCount={cartCount}
          storeProfile={storeProfile}
          onOpenCart={handleOpenCart}
          onOpenHome={navigateHome}
          onOpenSearch={handleOpenSearch}
          onToggleMenu={handleToggleMenu}
          menuOpen={isMenuOpen}
          onSelectOccasion={(occasion) => navigateShop(occasion)}
          onSelectArrangement={navigateShopByArrangement}
          onSelectCollection={navigateShopByCollection}
        />
      ) : route === "product" ? (
        selectedProduct ? (
          <StorefrontProductDetailPage
            key={selectedProduct.id}
            product={selectedProduct}
            relatedProducts={relatedProducts}
            cartCount={cartCount}
            cartTotalIdr={cartTotalIdr}
            cartOpen={isCartOpen}
            formatter={currencyFormatter}
            storeProfile={storeProfile}
            onBack={navigateBackToShop}
            onOpenHome={navigateHome}
            onOpenCart={handleOpenCart}
            onOpenSearch={handleOpenSearch}
            onToggleMenu={handleToggleMenu}
            menuOpen={isMenuOpen}
            onOpenProduct={navigateProduct}
            onAddToCart={handleAddToCart}
          />
        ) : salesLoading ? (
          <div className="min-h-screen bg-[var(--sf-cream)]" aria-busy="true" />
        ) : (
          <div className="flex min-h-screen flex-col bg-[var(--sf-cream)] text-black">
            <StorefrontHeader
              cartCount={cartCount}
              onOpenCart={handleOpenCart}
              onOpenHome={navigateHome}
              onOpenSearch={handleOpenSearch}
              onToggleMenu={handleToggleMenu}
              menuOpen={isMenuOpen}
            />
            <StorefrontContainer className="flex flex-1 items-center justify-center py-16 text-center"><main className="w-full max-w-3xl">
              <div className="space-y-6">
                <p className="sf-label text-black/45">Product unavailable</p>
                <h1 className="sf-page-title font-display">Product not found</h1>
                <p className="mx-auto max-w-md sf-body text-black/58">This product may have been removed or is no longer available.</p>
                <button
                  type="button"
                  onClick={() => navigateShop("all")}
                  className="sf-primary-action inline-flex items-center justify-center bg-black text-[#fdf6ee] hover:bg-black/85"
                >
                  Back to shop
                </button>
              </div>
            </main></StorefrontContainer>
          </div>
        )
      ) : (
        <div className="storefront-shop-page min-h-screen bg-[var(--sf-cream)] text-black">
          <StorefrontHeader
            cartCount={cartCount}
            onOpenCart={handleOpenCart}
            onOpenHome={navigateHome}
            onOpenSearch={handleOpenSearch}
            onToggleMenu={handleToggleMenu}
            menuOpen={isMenuOpen}
          />

          <StorefrontContainer className="space-y-7 pb-0 pt-0 sm:space-y-9 lg:space-y-9 lg:pb-0 lg:pt-5">
            {lastOrderNumber && (
              <div className="rounded-[var(--sf-radius-card)] bg-[#eee4cc] px-4 py-3.5 sf-support text-black">
                Order <span className="font-medium">{lastOrderNumber}</span>{" "}
                placed! Your order was received and is waiting for staff
                verification.
              </div>
            )}

            <StorefrontCategoryHero
              categoryLabel={
                collectionFilter !== "all"
                  ? collectionFilter
                  : arrangementFilter !== "all"
                    ? arrangementFilter
                    : categoryFilter !== "all"
                      ? categoryFilter
                      : "General Gifting"
              }
            />

            {seasonalShop && (
              <SeasonalLookbook
                shots={lookbookShots}
                onOpen={(productId) => {
                  if (productId) navigateProduct(productId);
                  else document.querySelector(".sf-product-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              />
            )}

            <StorefrontShopFilters
              activeCategoryLabel={
                collectionFilter !== "all"
                  ? collectionFilter
                  : arrangementFilter !== "all"
                    ? arrangementFilter
                    : categoryFilter !== "all"
                      ? categoryFilter
                      : "All categories"
              }
              onOpenCategories={navigateCategories}
              subCategoryFilter={subCategoryFilter}
              onSubCategoryFilterChange={handleSubCategoryFilterChange}
              availableSubCategories={availableSubCategories}
            />

            {showMonthPick && monthPickProduct && (
              <FlowerOfTheMonthBanner
                key={`fotm-${monthlyHighlight?.month ?? ""}`}
                product={monthPickProduct}
                note={monthlyHighlight?.note}
                formatter={currencyFormatter}
                onOpen={navigateProduct}
              />
            )}

            {featuredProducts.length > 0 && (
              <StorefrontProductRail
                key={`featured-${categoryFilter}-${subCategoryFilter}-${arrangementFilter}-${collectionFilter}-${query}`}
                title="Featured Products"
                products={featuredProducts}
                formatter={currencyFormatter}
                onOpen={navigateProduct}
              />
            )}

            <StorefrontProductGrid
              key={`${categoryFilter}-${subCategoryFilter}-${arrangementFilter}-${collectionFilter}-${query}`}
              title={featuredProducts.length > 0 || lookbookShots.length > 0 ? "All Products" : undefined}
              products={visibleGridProducts}
              formatter={currencyFormatter}
              onOpen={navigateProduct}
              hasMore={hasMoreGridProducts}
              onLoadMore={handleLoadMoreProducts}
            />

            <div ref={shopFooterRef}>
              <StorefrontFooter storeProfile={storeProfile} />
            </div>
          </StorefrontContainer>
        </div>
      )}

      <StorefrontSearchPanel
        open={isSearchOpen}
        value={searchDraft}
        resultCount={searchResultCount}
        onChange={handleSearchDraftChange}
        onSubmit={handleSearchSubmit}
        onClose={() => setIsSearchOpen(false)}
      />

      {((route === "shop" && seasonalShop) ||
        (route === "product" && selectedProduct && isSeasonalOccasion(selectedProduct.category))) && (
        <SeasonalSnow />
      )}

      <StorefrontNavigationDrawer
        open={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onOpenCategories={navigateCategories}
        onOpenAllFlowers={() => navigateShop("all")}
        onOpenCollection={navigateShopByCollection}
      />

      {route === "shop" &&
        cartCount > 0 &&
        !isCartOpen &&
        (
          <StorefrontMiniCart
            count={cartCount}
            totalIdr={cartTotalIdr}
            formatter={currencyFormatter}
            onOpen={handleOpenCart}
            concealed={!shopCartBarVisible}
            suppressUnderlay={isMenuOpen}
          />
        )}

      <CartDrawerContainer
        open={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        lines={cartLines}
        onIncrement={(lineId) => handleLineQuantityChange(lineId, 1)}
        onDecrement={(lineId) => handleLineQuantityChange(lineId, -1)}
        onOrderPlaced={handleOrderPlaced}
        onStartShopping={() => {
          setIsCartOpen(false)
          navigateShop('all')
        }}
        formatter={currencyFormatter}
      />
    </div>
  );
};

export default StorefrontPage;
