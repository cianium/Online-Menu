/* =========================================================
   ROMANO DIGITAL MENU
   Main Application
   Vanilla JavaScript
   Rv4.3
========================================================= */

"use strict";

// History entries belong to customer overlays, not to individual UI buttons.
window.RamenOverlayHistory = (() => {
    const key="__ramenCustomerOverlay", idleKey="__ramenCustomerIdle";
    let active=null,idle=null,serial=0,restoration;
    const state=()=>history.state&&typeof history.state==="object"?{...history.state}:{};
    const clean=()=>{const value=state();delete value[key];delete value[idleKey];return value;};
    const url=()=>location.pathname+location.search+location.hash;
    const restore=()=>{if(restoration)history.scrollRestoration=restoration;restoration=null;};
    function enter(id,close,options={}){
        if(active?.id===id)return;
        const previous=active;
        const next={id,close,token:Date.now()+"-"+(++serial),base:previous?.base||options.baseUrl||url(),onBack:options.onBack};
        const replace=Boolean(previous&&history.state?.[key]===previous.token)||Boolean(idle&&history.state?.[idleKey]===idle.token&&url()===idle.url);
        active=next;
        if(previous)previous.close();
        idle=null;
        if(!previous){restoration=history.scrollRestoration;history.scrollRestoration="manual";}
        if(!replace&&options.baseUrl&&url()===options.url)history.replaceState(clean(),"",options.baseUrl);
        const nextState={...clean(),[key]:next.token};
        if(replace)history.replaceState(nextState,"",options.url||url());
        else history.pushState(nextState,"",options.url||url());
    }
    function leave(id,baseUrl){
        if(active?.id!==id)return;
        const record=active;active=null;
        const destination=baseUrl||url();
        // Explicit close is synchronous. Reuse the dismissed history slot on
        // the next overlay instead of starting a racing history.back traversal.
        idle={token:record.token,url:destination,base:record.base};
        history.replaceState({...clean(),[idleKey]:idle.token},"",destination);
        restore();
    }
    window.addEventListener("popstate",()=>{
        if(active&&history.state?.[key]!==active.token){
            const record=active;
            if(record.onBack?.()){history.pushState({...clean(),[key]:record.token},"",url());return;}
            active=null;idle=null;restore();record.close();return;
        }
        if(!active&&history.state?.[key])history.replaceState(clean(),"",url());
        // If a user backs out of an already dismissed same-URL slot, consume
        // only that duplicate; normal fragment or cross-document Back is untouched.
        if(!active&&idle&&history.state?.[idleKey]!==idle.token){
            const duplicate=url()===idle.url&&idle.url===idle.base;
            idle=null;if(duplicate)history.back();
        }
    });
    if(history.state?.[key]||history.state?.[idleKey])history.replaceState(clean(),"",url());
    return Object.freeze({enter,leave});
})()


/* =========================================================
   01. ROMANO STORAGE
========================================================= */

const ROMANO_STORAGE_KEYS = {

    restaurant:
        globalThis.RomanoDemoBranches?.scope("romano_restaurant") ?? "romano_restaurant",

    categories:
        globalThis.RomanoDemoBranches?.scope("romano_categories") ?? "romano_categories",

    products:
        globalThis.RomanoDemoBranches?.scope("romano_products") ?? "romano_products"

};


/* =========================================================
   02. STORAGE HELPERS
========================================================= */

/**
 * Read JSON data from localStorage.
 *
 * @param {string} key
 * @param {*} fallback
 * @returns {*}
 */

function getStoredData(key, fallback) {

    try {

        const stored =
            localStorage.getItem(key);


        if (!stored) {

            return fallback;

        }


        return JSON.parse(stored);

    } catch (error) {

        console.error(
            `ROMANO storage read error [${key}]`,
            error
        );


        return fallback;

    }

}


/**
 * Write JSON data to localStorage.
 *
 * @param {string} key
 * @param {*} value
 * @returns {boolean}
 */

function setStoredData(key, value) {

    try {

        localStorage.setItem(
            key,
            JSON.stringify(value)
        );


        return true;

    } catch (error) {

        console.error(
            `ROMANO storage write error [${key}]`,
            error
        );


        return false;

    }

}


/**
 * Allow only safe navigation URLs for administrator-provided links.
 */
function getSafeExternalUrl(value) {
    const raw = String(value || "").trim();
    if (!raw || raw === "#") return "";
    try {
        const url = new URL(raw, window.location.href);
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
        return url.href;
    } catch (_) {
        return "";
    }
}


/**
 * Allow seed/local images and the compressed data URLs generated by the admin.
 */
function getSafeImageSource(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(raw)) return raw;
    try {
        const url = new URL(raw, window.location.href);
        if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
        if (url.protocol === "file:" && window.location.protocol === "file:" && !url.host) return url.href;
    } catch (_) { /* Invalid URLs are not image sources. */ }
    return "";
}

/**
 * Return a localized, content-derived mark when a product image is unavailable.
 */
function getImageFallbackLabel(value) {
    return Array.from(String(value || "").trim())[0] || "•";
}


/* =========================================================
   03. APPLICATION DATA
========================================================= */

/*
 * data.js provides the default seed data.
 *
 * localStorage becomes the active data source after
 * the Admin Panel has saved changes.
 */

let restaurantConfig =
    getStoredData(
        ROMANO_STORAGE_KEYS.restaurant,
        structuredClone(restaurantData)
    );


let menuCategories =
    getStoredData(
        ROMANO_STORAGE_KEYS.categories,
        structuredClone(categories)
    );


let menuProducts =
    getStoredData(
        ROMANO_STORAGE_KEYS.products,
        structuredClone(products)
    );


/**
 * Normalize all application data.
 *
 * This protects the customer menu from old or incomplete
 * data that may have been created before the Admin Panel
 * was introduced.
 */

function normalizeApplicationData() {
    if (!restaurantConfig || typeof restaurantConfig !== "object" || Array.isArray(restaurantConfig)) {
        restaurantConfig = structuredClone(restaurantData);
    }

    if (!Array.isArray(menuCategories)) {
        menuCategories = structuredClone(categories);
    }

    if (!Array.isArray(menuProducts)) {
        menuProducts = structuredClone(products);
    }

    menuCategories = menuCategories
        .filter(category => category && typeof category === "object")
        .map(category => ({
            ...category,
            id: String(category.id || "").trim(),
            name: String(category.name || "").trim(),
            image: getSafeImageSource(category.image)
        }))
        .filter(category => category.id && category.name);

    menuProducts = menuProducts
        .filter(product => product && typeof product === "object")
        .map(product => ({
            ...product,
            id: String(product.id || "").trim(),
            name: String(product.name || "").trim(),
            category: String(product.category || "").trim(),
            price: Number.isFinite(Number(product.price)) && Number(product.price) > 0 ? Number(product.price) : 0,
            active: product.active !== false,
            featured: product.featured === true,
            badge: String(product.badge || "").trim(),
            rating: product.rating ?? 0,
            image: getSafeImageSource(product.image),
            description: String(product.description || "").trim(),
            categoryName: getCategoryName(product.category, product.categoryName),
            // Lets the language layer show the category in any language without a second lookup.
            categoryTranslations: menuCategories.find(item => item.id === String(product.category || "").trim())?.translations
        }))
        .filter(product => product.id && product.name && product.category);
}


/**
 * Return category name using the current category list.
 *
 * @param {string} categoryId
 * @param {string} fallback
 * @returns {string}
 */

function getCategoryName(
    categoryId,
    fallback = ""
) {

    const category =
        menuCategories.find(
            item =>
                item.id === categoryId
        );


    return (
        category?.name ||
        fallback ||
        ""
    );

}


/* Normalize data before rendering. */

normalizeApplicationData();


/* =========================================================
   04. DOM ELEMENTS
========================================================= */

let productModalPreviousFocus = null;
let productModalReturnTarget = null;
let productModalPreviousHash = "";
let menuDataMode = "loading";
const restaurantSlug = document.body.dataset.restaurantSlug || new URLSearchParams(location.search).get("restaurant") || "romano";

const DOM = {

    body:
        document.body,

    header:
        document.querySelector(".site-header"),

    brandName:
        document.querySelectorAll(".brand-name, [data-restaurant-brand]"),

    brandTagline:
        document.querySelectorAll(".brand-tagline, [data-restaurant-tagline], .hero-eyebrow"),

    menuToggle:
        document.querySelector(".menu-toggle"),

    mainNavigation:
        document.querySelector(".main-navigation"),

    navigationClose:
        document.querySelector(".navigation-close"),

    navigationList:
        document.querySelector(".navigation-list"),

    navigationCategoryList:
        document.querySelector(".navigation-category-list"),

    categoriesGrid:
        document.querySelector("#categories-grid"),

    featuredProducts:
        document.querySelector("#featured-products"),

    menuCategories:
        document.querySelector("#menu-categories"),

    restaurantAddress:
        document.querySelectorAll(
            "[data-restaurant-address]"
        ),

    restaurantPhone:
        document.querySelectorAll(
            "[data-restaurant-phone]"
        ),

    restaurantInstagram:
        document.querySelectorAll(
            "[data-restaurant-instagram]"
        ),

    productModal:
        document.querySelector(".product-modal"),

    modalBackdrop:
        document.querySelector(".modal-backdrop"),

    modalClose:
        document.querySelector(".modal-close"),

    modalImage:
        document.querySelector(
            "#modal-product-image"
        ),

    modalCategory:
        document.querySelector(
            ".modal-category"
        ),

    modalTitle:
        document.querySelector(
            ".modal-title"
        ),

    modalDescription:
        document.querySelector(
            ".modal-description"
        ),

    modalMeta:
        document.querySelector(
            "#modal-product-meta"
        )

};


/* =========================================================
   05. INITIALIZATION
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    initializeApplication
);


async function initializeApplication() {

    const dismissSplash = initializeSplashScreen();


    /*
     * Re-read localStorage at initialization time.
     *
     * This makes the application safer when the page is
     * opened after changes were made by the Admin Panel.
     */

    // Do not show local/admin data while the public source is being resolved.
    restaurantConfig = { name: "", tagline: "", description: "", address: "", phone: "", instagram: "" };
    menuProducts = [];
    menuCategories = [];
    const cacheKey = `romano_public_menu:${restaurantSlug}`;
    const validSnapshot = data => data && data.restaurant && typeof data.restaurant === "object" && !Array.isArray(data.restaurant) && Array.isArray(data.categories) && Array.isArray(data.products);
    const applySnapshot = data => {
        restaurantConfig = { ...data.restaurant, instagram: data.restaurant.instagram || data.restaurant.instagram_url || "" };
        menuCategories = data.categories;
        menuProducts = data.products;
        normalizeApplicationData();
    };
    try {
        const remote = await window.RomanoPublicAPI.load(restaurantSlug, window.ROMANO_I18N?.language || "fa");
        if (remote === null) {
            menuDataMode = "demo";
            refreshApplicationData();
        } else {
            if (!validSnapshot(remote)) throw new Error("Invalid public menu response");
            applySnapshot(remote);
            menuDataMode = "public";
            setStoredData(cacheKey, { savedAt: Date.now(), data: remote });
        }
    } catch (error) {
        const cached = getStoredData(cacheKey, null);
        const age = Date.now() - Number(cached?.savedAt);
        if (!window.RomanoPublicAPI.standalone && (!error.status || error.status >= 500) && age >= 0 && age < 86400000 && validSnapshot(cached?.data)) {
            applySnapshot(cached.data);
            menuDataMode = "offline";
        } else {
            menuDataMode = "unavailable";
        }
        console.warn("Public menu could not be refreshed:", error);
    }

    renderRestaurantInformation();

    renderCategories();

    renderFeaturedProducts();

    renderMenuCategories();

    renderNavigation();

    enhanceHorizontalScrollers();

    initializeMenu();

    initializeModal();
    syncBodyScrollLock();

    initializeImageFallbacks();

    initializeHeroMenuButton();

    initializeCategoryObserver();
    initializePrimaryNavigationObserver();
    window.dispatchEvent(new CustomEvent("romano:data-updated"));

    document.addEventListener("romano:language-changed", () => {
        renderRestaurantInformation();
        renderCategories();
        renderFeaturedProducts();
        renderMenuCategories();
        renderNavigation();
        enhanceHorizontalScrollers();
        initializeCategoryObserver();
        initializePrimaryNavigationObserver();
        if (DOM.productModal?.classList.contains("is-open") && window.RomanoActiveProduct?.id) {
            openProductModal(window.RomanoActiveProduct.id);
        }
        window.dispatchEvent(new CustomEvent("romano:data-updated"));
    });

    dismissSplash();

}


/**
 * Reveal the menu when its data and controls are ready, not when every image
 * or optional font finishes loading. Keep a bounded fallback for slow APIs.
 */
function initializeSplashScreen() {
    const splash = document.querySelector("#splash-screen");
    if (!splash) return () => {};

    let hidden = false;
    const hideSplash = () => {
        if (hidden) return;
        hidden = true;
        window.clearTimeout(safetyTimeout);
        splash.classList.add("is-hidden");
        splash.setAttribute("aria-hidden", "true");
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            splash.remove();
        } else {
            window.setTimeout(() => splash.remove(), 650);
        }
    };
    const safetyTimeout = window.setTimeout(hideSplash, 1500);
    return hideSplash;
}


/* =========================================================
   06. DATA REFRESH
========================================================= */

/**
 * Reload current application data from localStorage.
 *
 * This is intentionally kept separate from initialization
 * so the application can refresh its data when necessary.
 */

function refreshApplicationData() {

    restaurantConfig =
        getStoredData(
            ROMANO_STORAGE_KEYS.restaurant,
            structuredClone(restaurantData)
        );


    menuCategories =
        getStoredData(
            ROMANO_STORAGE_KEYS.categories,
            structuredClone(categories)
        );


    menuProducts =
        getStoredData(
            ROMANO_STORAGE_KEYS.products,
            structuredClone(products)
        );


    normalizeApplicationData();

}


/* =========================================================
   07. RESTAURANT INFORMATION
========================================================= */

function renderRestaurantInformation() {

    const localizedRestaurant = window.ROMANO_I18N?.localizeRestaurant?.(restaurantConfig) || restaurantConfig;

    if (menuDataMode !== "loading") {
        const unavailable = menuDataMode === "unavailable";
        const i18n = window.ROMANO_I18N;
        const name = unavailable ? "" : (localizedRestaurant.name || "");
        const menuTitle = i18n.ui("menuTitle");
        const title = name ? `${name} | ${menuTitle}` : menuTitle;
        const description = unavailable ? i18n.ui("menuUnavailable") : (localizedRestaurant.description || title);
        document.querySelector(".hero-description").textContent = description;
        document.title = title;
        for (const selector of ['meta[name="description"]', 'meta[property="og:description"]']) document.querySelector(selector)?.setAttribute("content", description);
        document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
        document.querySelector('meta[property="og:site_name"]')?.setAttribute("content", name);
        // Never advertise a missing restaurant as the seeded demo; never loosen private-export robots rules.
        if (unavailable) document.querySelector('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow");
        const locales = {fa:"fa_IR",en:"en_US",tr:"tr_TR",ar:"ar_AR"};
        const locale = locales[i18n.language];
        document.querySelector('meta[property="og:locale"]')?.setAttribute("content", locale);
        const alternatives = Object.values(locales).filter(value => value !== locale);
        document.querySelectorAll('meta[property="og:locale:alternate"]').forEach((node, index) => node.setAttribute("content", alternatives[index]));
    }

    DOM.brandName.forEach(
        element => {

            element.textContent =
                (localizedRestaurant.name || restaurantConfig.name || "");

        }
    );


    DOM.brandTagline.forEach(
        element => {

            element.textContent =
                (localizedRestaurant.tagline || restaurantConfig.tagline || "");

        }
    );


    DOM.restaurantAddress.forEach(
        element => {

            element.textContent =
                (localizedRestaurant.address || restaurantConfig.address || "");

        }
    );


    DOM.restaurantPhone.forEach(element=>{
        const phone=String(restaurantConfig.phone||"").trim();
        element.textContent=phone;
        element.removeAttribute("href");
        const number=restaurantDialDestination(phone);
        if(number)element.href=number;
        const row=element.closest(".footer-contact-row");if(row)row.hidden=!phone;
    });
    DOM.restaurantAddress.forEach(element=>{const row=element.closest(".footer-contact-row");if(row)row.hidden=!element.textContent.trim();});
    DOM.restaurantInstagram.forEach(element=>{
        const instagram=/^https?:\/\//i.test(String(restaurantConfig.instagram||"").trim())?getSafeExternalUrl(restaurantConfig.instagram):"";
        element.removeAttribute("href");
        element.removeAttribute("target");element.removeAttribute("rel");
        if(instagram&&["demo","public","offline"].includes(menuDataMode)){element.href=instagram;element.target="_blank";element.rel="noopener noreferrer";}
        const social=element.closest(".footer-social");if(social)social.hidden=!element.hasAttribute("href");
    });
    const contact=document.querySelector(".footer-contact");
    if(contact)contact.hidden=[...contact.querySelectorAll(".footer-contact-row")].every(row=>row.hidden);

}


/* =========================================================
   08. CATEGORIES
========================================================= */

function restaurantDialDestination(raw){
    const value=String(raw||"").trim(),number=value.replace(/[^+\d]/g,"");
    if(!/^[+\d\s().-]{5,25}$/.test(value)||!/^\+?[0-9]{7,15}$/.test(number)||/^(?:\+98|0)31[0]+$/.test(number))return "";
    return ["demo","public","offline"].includes(menuDataMode)?"tel:"+number:"";
}

function renderCategories() {

    if (!DOM.categoriesGrid) {

        return;

    }


    DOM.categoriesGrid.innerHTML =
        "";


    const availableCategories = menuCategories.filter(category =>
        getProductsByCategory(category.id).length > 0
    );

    availableCategories.forEach((category, index) => {
        DOM.categoriesGrid.appendChild(createCategoryCard(category, index));
    });

}


/**
 * Create one category card.
 *
 * @param {Object} category
 * @param {number} index
 * @returns {HTMLElement}
 */

function createCategoryCard(
    category,
    index
) {

    category = window.ROMANO_I18N?.localizeCategory(category) || category;

    const article =
        document.createElement("article");


    article.className =
        "category-card";


    article.dataset.category =
        category.id;


    article.tabIndex =
        0;


    article.setAttribute(
        "role",
        "button"
    );


    const labelId = `category-card-name-${index}`;
    article.setAttribute("aria-labelledby", labelId);


    article.innerHTML = `

        <div class="category-image">
            ${category.image
                ? `<img src="${escapeAttribute(category.image)}" alt="" loading="lazy" decoding="async">`
                : `<div class="image-fallback" aria-hidden="true">${escapeHTML(String(category.name || "").trim().charAt(0) || "•")}</div>`}
        </div>


        <div class="category-overlay"></div>


        <div class="category-content">

            <h3 class="category-name" id="${labelId}">
                ${escapeHTML(category.name)}
            </h3>


            <svg class="category-arrow" aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>

        </div>

    `;


    const activateCategory = () => {

        scrollToCategory(
            category.id
        );

    };


    article.addEventListener(
        "click",
        activateCategory
    );


    article.addEventListener(
        "keydown",
        event => {

            if (
                event.key === "Enter" ||
                event.key === " "
            ) {

                event.preventDefault();

                activateCategory();

            }

        }
    );


    return article;

}


/* =========================================================
   09. FEATURED PRODUCTS
========================================================= */

function renderFeaturedProducts() {

    if (!DOM.featuredProducts) {

        return;

    }


    DOM.featuredProducts.innerHTML =
        "";


    const featured =
        getFeaturedProducts();


    // One shared card design, including the first featured dish.
    const railProducts = featured;
    DOM.featuredProducts.hidden = railProducts.length === 0;
    const shell = DOM.featuredProducts.closest(".products-scroll-shell");
    if (shell) shell.hidden = railProducts.length === 0;
    railProducts.forEach(
        product => {

            const card =
                createProductCard(
                    product
                );


            DOM.featuredProducts.appendChild(
                card
            );

        }
    );


    /*
     * If no active featured product exists,
     * hide the section instead of leaving an empty block.
     */

    const section =
        DOM.featuredProducts.closest(
            "section"
        );


    if (section) {

        section.hidden =
            featured.length === 0;

    }

}


/* =========================================================
   10. MENU CATEGORIES
========================================================= */

function renderMenuCategories() {

    if (!DOM.menuCategories) {

        return;

    }


    DOM.menuCategories.innerHTML =
        "";


    menuCategories.forEach(
        (category, index) => {

            const categoryProducts =
                getProductsByCategory(
                    category.id, true
                );


            /*
             * Do not display empty categories.
             */

            if (
                categoryProducts.length === 0
            ) {

                return;

            }


            const section =
                createMenuCategory(
                    category,
                    categoryProducts,
                    index
                );


            DOM.menuCategories.appendChild(
                section
            );

        }
    );

    document.dispatchEvent(new CustomEvent("romano:catalog-rendered"));
}


/**
 * Create complete category section.
 *
 * @param {Object} category
 * @param {Array} categoryProducts
 * @param {number} index
 * @returns {HTMLElement}
 */

function createMenuCategory(
    category,
    categoryProducts,
    index
) {

    category = window.ROMANO_I18N?.localizeCategory(category) || category;
    categoryProducts = categoryProducts.map(product => window.ROMANO_I18N?.localizeProduct(product) || product);

    const section =
        document.createElement("section");


    section.className =
        "menu-category";


    section.id =
        `category-${category.id}`;


    section.innerHTML = `

        <div class="menu-category-header">

            <div class="menu-category-heading">

                <span class="menu-category-index">
                    ${String(index + 1).padStart(2, "0")}
                </span>

                <h2 class="menu-category-title">
                    ${escapeHTML(category.name)}
                </h2>

            </div>


            <span class="menu-category-count">
                ${window.ROMANO_I18N?.ui?.("menuCount", categoryProducts.length) || `${categoryProducts.length} انتخاب`}
            </span>

        </div>


        <div class="menu-category-products"></div>

    `;


    const productsContainer =
        section.querySelector(
            ".menu-category-products"
        );


    categoryProducts.forEach(
        product => {

            productsContainer.appendChild(
                createProductCard(product)
            );

        }
    );


    return section;

}



/* =========================================================
   10b. RATING STARS + HORIZONTAL SCROLL UX
========================================================= */

/**
 * Parse rating string/number into 0–5 integer.
 * @param {string|number} rating
 * @returns {number}
 */
function parseRatingValue(rating) {

    if (typeof rating === "number") {

        return Math.min(
            5,
            Math.max(
                0,
                Math.round(rating)
            )
        );

    }


    const text =
        String(
            rating || ""
        );


    const stars =
        text.match(
            /★/g
        );


    if (stars) {

        return Math.min(
            5,
            stars.length
        );

    }


    const numeric =
        parseFloat(
            text
        );


    if (
        Number.isFinite(
            numeric
        )
    ) {

        return Math.min(
            5,
            Math.max(
                0,
                Math.round(
                    numeric
                )
            )
        );

    }


    return 0;

}


/**
 * Render editorial SVG star row.
 * @param {string|number} rating
 * @returns {string}
 */
function renderRatingStars(rating) {

    const value =
        parseRatingValue(
            rating
        );


    if (!value) return "";
    const parts = [
        `<span class="product-rating" role="img" aria-label="${escapeAttribute(window.ROMANO_I18N?.ui?.("rating", value) || `امتیاز ${value} از ۵`)}">`
    ];


    for (
        let index = 1;
        index <= 5;
        index += 1
    ) {

        const filled =
            index <= value
                ? " is-filled"
                : "";


        parts.push(
            `<svg class="product-star${filled}" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M12 3.2l2.4 5.1 5.6.6-4.2 3.8 1.2 5.5L12 15.6 6.9 18.2l1.2-5.5L4 8.9l5.6-.6L12 3.2z"/></svg>`
        );

    }


    parts.push(
        "</span>"
    );


    return parts.join(
        ""
    );

}


/**
 * Wrap horizontal product rows with prev/next controls.
 */
const horizontalScrollUpdates = new WeakMap();
let horizontalResizeBound = false;
function customerScrollBehavior() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}
function enhanceHorizontalScrollers() {
    if (!horizontalResizeBound) {
        horizontalResizeBound = true;
        window.addEventListener("resize", () => {
            document.querySelectorAll(".products-grid-horizontal").forEach(node => horizontalScrollUpdates.get(node)?.());
        }, { passive: true });
    }

    const scrollers =
        document.querySelectorAll(
            ".products-grid-horizontal"
        );


    scrollers.forEach(
        scroller => {

            const existing = scroller.closest(".products-scroll-shell");
            if (existing) {
                existing.querySelector(".products-scroll-btn--prev")?.setAttribute("aria-label", window.ROMANO_I18N.ui("previous"));
                existing.querySelector(".products-scroll-btn--next")?.setAttribute("aria-label", window.ROMANO_I18N.ui("next"));
                horizontalScrollUpdates.get(scroller)?.();
                return;
            }


            const shell =
                document.createElement(
                    "div"
                );


            shell.className =
                "products-scroll-shell";


            scroller.parentNode.insertBefore(
                shell,
                scroller
            );


            shell.appendChild(
                scroller
            );


            const prev =
                document.createElement(
                    "button"
                );


            prev.type =
                "button";

            prev.className =
                "products-scroll-btn products-scroll-btn--prev";

            prev.setAttribute(
                "aria-label",
                window.ROMANO_I18N?.ui?.("previous") || "مشاهده موارد قبلی"
            );

            prev.innerHTML =
                `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;


            const next =
                document.createElement(
                    "button"
                );


            next.type =
                "button";

            next.className =
                "products-scroll-btn products-scroll-btn--next";

            next.setAttribute(
                "aria-label",
                window.ROMANO_I18N?.ui?.("next") || "مشاهده موارد بعدی"
            );

            next.innerHTML =
                `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;


            shell.appendChild(
                prev
            );

            shell.appendChild(
                next
            );


            const updateButtons =
                () => {

                    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
                    const direction = getComputedStyle(scroller).direction;
                    const raw = scroller.scrollLeft;
                    // Modern engines use zero at inline-start and negative offsets in RTL.
                    const normalized = Math.min(maxScroll, Math.max(0, direction === "rtl" ? -raw : raw));

                    prev.hidden = maxScroll < 8 || normalized < 8;
                    next.hidden = maxScroll < 8 || normalized > maxScroll - 8;

                };


            const scrollByDir =
                direction => {

                    const amount =
                        Math.max(
                            240,
                            Math.floor(
                                scroller.clientWidth * 0.72
                            )
                        );


                    scroller.scrollBy(
                        {
                            left:
                                direction * amount * (
                                    document.documentElement.dir === "rtl"
                                        ? -1
                                        : 1
                                ),
                            behavior: customerScrollBehavior()
                        }
                    );

                };


            prev.addEventListener(
                "click",
                () => scrollByDir(
                    -1
                )
            );


            next.addEventListener(
                "click",
                () => scrollByDir(
                    1
                )
            );


            scroller.addEventListener(
                "scroll",
                updateButtons,
                {
                    passive:
                        true
                }
            );


            horizontalScrollUpdates.set(scroller, updateButtons);
            requestAnimationFrame(updateButtons);

        }
    );

}


/* =========================================================
   11. PRODUCT CARD
========================================================= */

function createProductCard(product) {

    product = window.ROMANO_I18N?.localizeProduct(product) || product;

    const article =
        document.createElement("article");


    article.className =
        "product-card";


    article.dataset.productId =
        product.id;


    const badge =
        product.badge
            ? `
                <span class="product-badge">
                    ${escapeHTML(product.badge)}
                </span>
              `
            : "";


    const price =
        product.price > 0
            ? `
                <span class="product-price">
                    ${formatPrice(product.price)}
                </span>
              `
            : `<span class="product-price price-unavailable">${escapeHTML(window.ROMANO_I18N.ui("askPrice"))}</span>`;


    const detailsLabel = window.ROMANO_I18N.ui("signatureButton");
    article.innerHTML = `

        ${window.RomanoMenuExperience?.favoriteButton(product.id) || ""}
        <div class="product-image-wrapper">
            ${product.image
                ? `<img src="${escapeAttribute(product.image)}" alt="${escapeAttribute(product.name)}" loading="lazy" decoding="async">`
                : `<div class="image-fallback" aria-hidden="true">${escapeHTML(getImageFallbackLabel(product.name))}</div>`}
            ${badge}
        </div>


        <div class="product-body">

            <div class="product-topline">

                <span class="product-category">
                    ${escapeHTML(product.categoryName)}
                </span>

                ${renderRatingStars(product.rating)}

            </div>


            <div class="product-heading-row">
                <h3 class="product-name"><button class="product-detail-trigger" type="button" aria-label="${escapeAttribute(`${detailsLabel} — ${product.name}`)}">${escapeHTML(product.name)}</button></h3>


                ${price}
            </div>


            <p class="product-description">
                ${escapeHTML(product.description)}
            </p>


        </div>

    `;


    const button =
        article.querySelector(
            ".product-detail-trigger"
        );


    button.addEventListener(
        "click",
        event => {

            event.preventDefault();


            openProductModal(
                product.id,
                event.currentTarget
            );

        }
    );


    article.addEventListener("click",event=>{
        if(event.defaultPrevented||event.target.closest("button,a,input,select,textarea,label"))return;
        if(window.getSelection()?.toString())return;
        openProductModal(product.id,button);
    });
    return article;

}


/* =========================================================
   12. BODY SCROLL LOCK
========================================================= */

/*
 * Both the product modal and the hamburger navigation lock
 * page scroll by adding "modal-open" to <body>. Two
 * independent overlays share one class, so the lock must be
 * derived from BOTH states every time either one changes —
 * otherwise closing one overlay can unlock scroll while the
 * other overlay is still open.
 */

function syncBodyScrollLock() {

    const navigationOpen =
        DOM.mainNavigation?.classList.contains(
            "is-open"
        ) ?? false;


    const modalOpen =
        DOM.productModal?.classList.contains(
            "is-open"
        ) ?? false;


    DOM.body.classList.toggle("modal-open", navigationOpen || modalOpen);
    DOM.productModal.inert = !modalOpen;
    DOM.mainNavigation.inert = !navigationOpen || modalOpen;
    document.querySelector("#main-content").inert = navigationOpen || modalOpen;
    document.querySelector(".site-footer").inert = navigationOpen || modalOpen;
    DOM.header.inert = modalOpen || navigationOpen;
    const bottomNav = document.querySelector(".ramen-bottom-nav");
    if (bottomNav) bottomNav.inert = navigationOpen || modalOpen;

}


/* =========================================================
   13. PRODUCT MODAL
========================================================= */

function initializeModal() {
    if (!DOM.productModal) return;

    DOM.productModal.addEventListener("click", event => {
        if (event.target.closest("[data-modal-close]")) closeProductModal();
    });

    document.addEventListener("keydown", event => {
        if (!DOM.productModal.classList.contains("is-open")) return;

        if (event.key === "Escape") {
            event.preventDefault();
            closeProductModal();
            return;
        }

        if (event.key !== "Tab") return;

        const focusables = Array.from(DOM.productModal.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(element => element.offsetParent !== null);

        if (!focusables.length) {
            event.preventDefault();
            DOM.modalClose?.focus();
            return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || !DOM.productModal.contains(document.activeElement))) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !DOM.productModal.contains(document.activeElement))) {
            event.preventDefault();
            first.focus();
        }
    });
}


/**
 * Open product modal.
 *
 * @param {string} productId
 */

function openProductModal(productId, opener = null) {

    const rawProduct =
        getProductById(
            productId
        );

    const product =
        rawProduct
            ? (window.ROMANO_I18N?.localizeProduct?.(rawProduct) || rawProduct)
            : rawProduct;


    if (
        !product ||
        !DOM.productModal
    ) {

        return;

    }

    const opening = !DOM.productModal.classList.contains("is-open");
    if (opening) {
        productModalPreviousHash = location.hash.startsWith("#product-") ? "#menu" : location.hash;
        productModalPreviousFocus = opener instanceof HTMLElement
            ? opener
            : document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // Keep the originating surface and product identity even if localization or
        // catalog refresh replaces the original card while the dialog is open.
        const origin = productModalPreviousFocus;
        productModalReturnTarget = origin?.matches(".product-detail-trigger, [data-signature-product]")
            ? { id: String(product.id), surface: origin.closest("#featured") ? "featured" : "menu", signature: origin.matches("[data-signature-product]") }
            : null;
    }

    // Public UI state for progressive enhancements (share/deep-link).
    // The core modal remains the single owner of product selection.
    window.RomanoActiveProduct = product;

    if (DOM.modalImage) {
        const imageWrapper = DOM.modalImage.closest(".modal-image-wrapper");
        DOM.modalImage.dataset.fallbackApplied = "";
        DOM.modalImage.style.display = "";

        imageWrapper?.querySelectorAll(".image-fallback").forEach(node => node.remove());

        const safeImage = getSafeImageSource(product.image);
        if (safeImage) {
            DOM.modalImage.src = safeImage;
            DOM.modalImage.alt = product.name || "";
            if (imageWrapper) imageWrapper.hidden = false;
        } else {
            DOM.modalImage.removeAttribute("src");
            DOM.modalImage.alt = "";
            if (imageWrapper) {
                imageWrapper.hidden = false;
                const fallback = document.createElement("div");
                fallback.className = "image-fallback";
                fallback.setAttribute("aria-hidden", "true");
                fallback.textContent = getImageFallbackLabel(product.name);
                imageWrapper.appendChild(fallback);
            }
        }
    }


    if (DOM.modalCategory) {

        DOM.modalCategory.textContent =
            product.categoryName || "";

    }


    if (DOM.modalTitle) {

        DOM.modalTitle.textContent =
            product.name || "";

    }


    if (DOM.modalDescription) {

        DOM.modalDescription.textContent =
            product.description || "";

    }


    if (DOM.modalMeta) {

        DOM.modalMeta.replaceChildren();
        if(product.rating){
            const rating=document.createElement("span");rating.className="r27-modal-rating";
            const score=Math.max(0,Math.min(5,parseRatingValue(product.rating)||0));
            rating.textContent="★".repeat(Math.round(score))+"☆".repeat(5-Math.round(score));
            rating.setAttribute("role","img");rating.setAttribute("aria-label",window.ROMANO_I18N.ui("rating",score));DOM.modalMeta.append(rating);
        }
        if(product.price>0){const price=document.createElement("strong");price.className="r27-modal-price";price.textContent=formatPrice(product.price);DOM.modalMeta.append(price);}
    }

    DOM.productModal.classList.add(
        "is-open"
    );


    DOM.productModal.setAttribute(
        "aria-hidden",
        "false"
    );

    syncBodyScrollLock();
    if(opening)window.RamenOverlayHistory.enter("product",closeProductModal,{
        url:`${location.pathname}${location.search}#product-${encodeURIComponent(product.id)}`,
        baseUrl:`${location.pathname}${location.search}${productModalPreviousHash}`
    });
    document.dispatchEvent(new CustomEvent("romano:product-opened", { detail: { id: product.id } }));
    // Focus only after all synchronous overlay changes, and never steal focus on a content refresh.
    if (opening || !DOM.productModal.contains(document.activeElement)) DOM.modalClose?.focus({preventScroll:true});

}


/**
 * Close product modal.
 */

function closeProductModal() {
    if (!DOM.productModal?.classList.contains("is-open")) return;

    DOM.productModal.classList.remove("is-open");
    DOM.productModal.setAttribute("aria-hidden", "true");
    syncBodyScrollLock();

    const target = productModalPreviousFocus;
    const returnTarget = productModalReturnTarget;
    productModalPreviousFocus = null;
    productModalReturnTarget = null;
    window.RomanoActiveProduct = null;
    window.RamenOverlayHistory.leave("product", `${location.pathname}${location.search}${productModalPreviousHash}`);

    // Restore immediately; a queued callback could interfere with a newly opened overlay.
    const focus = element => {
        if (!(element instanceof HTMLElement) || !element.isConnected || element.closest("[inert]") || element.matches(":disabled") || element === document.body) return false;
        element.focus({preventScroll:true});
        return document.activeElement === element;
    };
    if (focus(target)) return;
    if (returnTarget) {
        const surface = document.getElementById(returnTarget.surface);
        const id = CSS.escape(returnTarget.id);
        const selector = returnTarget.signature
            ? `[data-signature-product="${id}"]`
            : `.product-card[data-product-id="${id}"] .product-detail-trigger`;
        if (focus(surface?.querySelector(selector))) return;
    }
    // If a product disappears during a refresh, return to a stable menu landmark.
    if (!DOM.mainNavigation?.classList.contains("is-open")) focus(document.getElementById("menu"));
}


/* =========================================================
   14. CATEGORY NAVIGATION
========================================================= */

function scrollToCategory(categoryId) {
    closeNavigation();
    navigateCustomerView("menu",{focus:false,scroll:false});
    window.RomanoMenuExperience?.selectCategory(categoryId, true);
    document.getElementById("menu")?.focus({preventScroll:true});
    document.getElementById("category-"+categoryId)?.scrollIntoView({block:"start",behavior:customerScrollBehavior()});
}


/* =========================================================
   15. HAMBURGER MENU
========================================================= */

function initializeMenu() {

    if (!DOM.menuToggle || !DOM.mainNavigation) {
        return;
    }

    const panel =
        DOM.mainNavigation.querySelector(".navigation-inner");

    let previousFocus = null;

    DOM.menuToggle.addEventListener(
        "click",
        toggleNavigation
    );

    DOM.navigationClose?.addEventListener(
        "click",
        closeNavigation
    );

    DOM.mainNavigation.addEventListener(
        "click",
        event => {
            if (event.target === DOM.mainNavigation) {
                closeNavigation();
                return;
            }

            const link =
                event.target.closest("a[href]");

            if (!link || !DOM.mainNavigation.contains(link)) {
                return;
            }

            if (link.dataset.categoryLink === "true") {
                event.preventDefault();
                const id = link.getAttribute("href").slice("#category-".length);
                scrollToCategory(id);
                return;
            }
            closeNavigation();
        }
    );

    document.addEventListener(
        "keydown",
        event => {
            if (!DOM.mainNavigation?.classList.contains("is-open")) {
                return;
            }

            if (event.key === "Escape") {
                event.preventDefault();
                if(!closeNavigationServices())closeNavigation();
                return;
            }

            if (event.key !== "Tab" || !panel) {
                return;
            }

            const focusables = Array.from(
                panel.querySelectorAll(
                    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
                )
            ).filter(
                element =>
                    element.offsetParent !== null &&
                    !element.hasAttribute("aria-hidden")
            );

            if (!focusables.length) {
                return;
            }

            const first = focusables[0];
            const last = focusables[focusables.length - 1];

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    );

    DOM.navigationClose?.addEventListener(
        "keydown",
        event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                closeNavigation();
            }
        }
    );

    const service=document.querySelector("#navigation-service-toggle");
    service.addEventListener("click",()=>{
        if(!closeNavigationServices()){
            document.querySelector("#navigation-service-options").hidden=false;
            service.setAttribute("aria-expanded","true");
        }
    });
    DOM.mainNavigation.addEventListener("click",event=>{
        if(!event.target.closest(".navigation-service"))closeNavigationServices(false);
    });

    // Close this drawer before opening another overlay; focus returns to the hamburger.
    DOM.mainNavigation.querySelectorAll("[data-nav-panel]").forEach(button => {
        button.addEventListener("click", () => {
            closeNavigation();
            requestAnimationFrame(() => document.dispatchEvent(new CustomEvent("romano:open-customer-panel", {detail:{panel:button.dataset.navPanel}})));
        });
    });

    // Used by open/closeNavigation for focus restoration.
    DOM.mainNavigation.__romanoFocus = {
        get previous() {
            return previousFocus;
        },
        set previous(value) {
            previousFocus = value;
        }
    };
}


/**
 * Toggle navigation.
 */

function toggleNavigation() {

    if (!DOM.mainNavigation) {
        return;
    }

    const isOpen =
        DOM.mainNavigation.classList.contains("is-open");

    if (isOpen) {
        closeNavigation();
    } else {
        openNavigation();
    }
}


/**
 * Open navigation.
 */

function openNavigation() {

    if (!DOM.mainNavigation) {

        return;

    }

    const panel =
        DOM.mainNavigation.querySelector(".navigation-inner");

    if (DOM.mainNavigation.__romanoFocus) {
        DOM.mainNavigation.__romanoFocus.previous =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : DOM.menuToggle;
    }

    DOM.mainNavigation.classList.add(
        "is-open"
    );


    DOM.menuToggle?.classList.add(
        "is-active"
    );


    DOM.mainNavigation.setAttribute(
        "aria-hidden",
        "false"
    );
    window.RamenOverlayHistory.enter("navigation",closeNavigation,{onBack:closeNavigationServices});


    DOM.menuToggle?.setAttribute(
        "aria-expanded",
        "true"
    );

    DOM.menuToggle?.setAttribute(
        "aria-label",
        window.ROMANO_I18N.t("بستن منوی اصلی")
    );

    syncBodyScrollLock();

    // The drawer animates its visibility; wait until it is interactable
    // before moving focus so the browser does not reject focus on a
    // still-hidden descendant during the transition.
    window.setTimeout(() => {
        if (!DOM.mainNavigation?.classList.contains("is-open")) {
            return;
        }

        const firstFocusable =
            panel?.querySelector(
                'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );

        firstFocusable?.focus();
    }, 360);

}


/**
 * Close navigation.
 */

function closeNavigationServices(focus=true){
    const options=document.querySelector("#navigation-service-options");
    if(!options||options.hidden)return false;
    options.hidden=true;
    const toggle=document.querySelector("#navigation-service-toggle");
    toggle.setAttribute("aria-expanded","false");
    if(focus)toggle.focus({preventScroll:true});
    return true;
}

function closeNavigation() {

    if (!DOM.mainNavigation?.classList.contains("is-open")) {

        return;

    }

    const previousFocus =
        DOM.mainNavigation.__romanoFocus?.previous;

    if (DOM.mainNavigation.__romanoFocus) {
        DOM.mainNavigation.__romanoFocus.previous = null;
    }

    DOM.mainNavigation.classList.remove(
        "is-open"
    );
    closeNavigationServices(false);
    window.RamenOverlayHistory.leave("navigation");


    DOM.menuToggle?.classList.remove(
        "is-active"
    );


    DOM.mainNavigation.setAttribute(
        "aria-hidden",
        "true"
    );


    DOM.menuToggle?.setAttribute(
        "aria-expanded",
        "false"
    );

    DOM.menuToggle?.setAttribute(
        "aria-label",
        window.ROMANO_I18N.t("باز کردن منوی اصلی")
    );

    syncBodyScrollLock();

    requestAnimationFrame(() => {
        previousFocus?.focus?.();
    });

}


/* =========================================================
   16. NAVIGATION LINKS
========================================================= */

function renderNavigation() {

    const categoryList = DOM.navigationCategoryList || document.querySelector(".navigation-category-list");

    if (!categoryList) {
        return;
    }

    // The primary navigation is intentionally static. Only category links
    // are data-driven so the drawer cannot accumulate duplicate core routes.
    categoryList.innerHTML = "";

    const availableCategories =
        menuCategories.filter(
            category =>
                getProductsByCategory(category.id).length > 0
        );

    availableCategories.map(category => window.ROMANO_I18N?.localizeCategory?.(category) || category).forEach(category => {
        const item = document.createElement("li");
        item.dataset.categoryLink = "true";
        item.innerHTML = `
            <a href="#category-${escapeAttribute(category.id)}" data-category-link="true">
                <span class="navigation-category-media">${category.image ? `<img src="${escapeAttribute(getSafeImageSource(category.image))}" alt="" loading="lazy" decoding="async" width="96" height="64">` : `<span class="image-fallback">${escapeHTML(getImageFallbackLabel(category.name))}</span>`}</span>
                <span class="navigation-category-name">${escapeHTML(category.name)}</span>
            </a>
        `;
        categoryList.appendChild(item);
    });
}


/* =========================================================
   17. IMAGE FALLBACK
========================================================= */

function initializeImageFallbacks() {

    document.addEventListener(
        "error",
        event => {

            const element =
                event.target;


            if (
                element.tagName !== "IMG"
            ) {

                return;

            }


            handleImageError(
                element
            );

        },
        true
    );

}


/**
 * Replace broken image with a visual fallback.
 *
 * @param {HTMLImageElement} image
 */

function handleImageError(image) {

    if (
        image.dataset.fallbackApplied ===
        "true"
    ) {

        return;

    }


    image.dataset.fallbackApplied =
        "true";


    const wrapper =
        image.parentElement;


    if (!wrapper) {

        return;

    }


    const fallback =
        document.createElement("div");


    fallback.className =
        "image-fallback";


    fallback.textContent =
        getImageFallbackLabel(image.alt);


    image.style.display =
        "none";


    wrapper.appendChild(
        fallback
    );

}


/* =========================================================
   18. HERO MENU BUTTON
========================================================= */

// Static-safe hash routing: keep cart, language and guest session in one document.
let customerView = null;
function renderCustomerView(view) {
    const menu = document.getElementById("menu");
    if (!menu) return false;
    const changed = customerView !== view;
    customerView = view;
    menu.hidden = view !== "menu";
    for (const id of ["home","categories","featured"]) {
        document.getElementById(id).hidden = view === "menu";
    }
    const status = document.getElementById("menu-data-status");
    const home = document.getElementById("home");
    if (status && view === "menu" && status.parentElement !== menu) menu.prepend(status);
    if (status && view === "home" && status.parentElement !== home.parentElement) home.before(status);
    if (changed) window.dispatchEvent(new CustomEvent("romano:customer-view-changed",{detail:{view}}));
    return changed;
}

function navigateCustomerView(target, {focus=true,scroll=true} = {}) {
    if (!["home","featured","menu"].includes(target)) return;
    if (target!=="menu") window.RomanoMenuExperience?.closePanel();
    const hash = "#" + target;
    const view = target === "menu" ? "menu" : "home";
    if (location.hash !== hash) {
        const state = history.state && typeof history.state === "object" ? {...history.state} : {};
        delete state.__ramenCustomerOverlay;
        delete state.__ramenCustomerIdle;
        history.pushState(state,"",location.pathname+location.search+hash);
    }
    renderCustomerView(view);
    const section = document.getElementById(target);
    if (focus) section?.focus({preventScroll:true});
    if (scroll) {
        if (target === "home") window.scrollTo({top:0,behavior:"instant"});
        else section?.scrollIntoView({block:"start",behavior:"instant"});
    }
}

function initializeHeroMenuButton() {
    const syncRoute = () => {
        const hash = location.hash;
        // Direct product links open over the catalog; existing overlays retain their source view.
        if (hash.startsWith("#product-") && customerView !== null) return;
        const menu = hash === "#menu" || hash.startsWith("#category-") || hash.startsWith("#product-");
        const changed = renderCustomerView(menu ? "menu" : "home");
        if (hash.startsWith("#category-")) {
            let id;
            try { id = decodeURIComponent(hash.slice("#category-".length)); } catch { return; }
            if (window.RomanoMenuExperience?.selectCategory(id,true)) {
                document.getElementById("category-"+id)?.scrollIntoView({block:"start",behavior:"instant"});
            }
        } else if (changed && !hash.startsWith("#product-")) {
            if (menu) document.getElementById("menu")?.scrollIntoView({block:"start",behavior:"instant"});
            else if (hash === "#featured" || hash === "#contact" || hash === "#story") document.getElementById(hash.slice(1))?.scrollIntoView({block:"start",behavior:"instant"});
            else window.scrollTo({top:0,behavior:"instant"});
        }
    };
    syncRoute();
    window.addEventListener("popstate",syncRoute);
    window.addEventListener("hashchange",syncRoute);
    document.addEventListener("click",event=>{
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link=event.target.closest('a[href="#menu"],a[href="#home"],a[href="#featured"]');
        if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
        event.preventDefault();
        const target=link.getAttribute("href").slice(1);
        if (target==="menu" && customerView!=="menu") window.RomanoMenuExperience?.selectCategory("all",true);
        navigateCustomerView(target);
    });
}

/* =========================================================
   19. ACTIVE CATEGORY OBSERVER
========================================================= */

let categoryObserver = null;
let primaryNavigationObserver = null;

function initializeCategoryObserver() {

    categoryObserver?.disconnect();
    categoryObserver = null;

    const sections =
        document.querySelectorAll(
            ".menu-category"
        );


    if (
        sections.length === 0 ||
        !("IntersectionObserver" in window)
    ) {

        return;

    }


    categoryObserver =
        new IntersectionObserver(
            entries => {

                entries.forEach(
                    entry => {

                        if (
                            !entry.isIntersecting
                        ) {

                            return;

                        }


                        const categoryId =
                            entry.target.id.replace(
                                "category-",
                                ""
                            );


                        updateActiveNavigation(
                            categoryId
                        );

                    }
                );

            },
            {
                threshold: 0.35
            }
        );


    sections.forEach(section => categoryObserver.observe(section));

}


/**
 * Update active navigation item.
 *
 * @param {string} categoryId
 */

function updateActiveNavigation(
    sectionId
) {

    const links =
        document.querySelectorAll(
            ".navigation-list a, .navigation-category-list a"
        );

    if (!links.length) {
        return;
    }

    const isCategory =
        String(sectionId).startsWith("category-");

    links.forEach(link => {
        const href = link.getAttribute("href") || "";
        const isCategoryLink =
            link.closest(".navigation-category-list") !== null;

        if (isCategoryLink) {
            link.classList.toggle("is-active", isCategory && href === `#${sectionId}`);
            return;
        }

        const matchesPrimary =
            href === `#${isCategory ? "menu" : sectionId}`;

        link.classList.toggle(
            "is-active",
            matchesPrimary
        );
    });
}


/* =========================================================
   20. PRIMARY NAVIGATION OBSERVER
========================================================= */

function initializePrimaryNavigationObserver() {
    primaryNavigationObserver?.disconnect();
    primaryNavigationObserver = null;

    if (!("IntersectionObserver" in window)) {
        return;
    }

    const sections =
        document.querySelectorAll(
            "#home, #featured, #menu, #contact"
        );

    if (!sections.length) {
        return;
    }

    primaryNavigationObserver =
        new IntersectionObserver(
            entries => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) {
                        return;
                    }

                    updateActiveNavigation(entry.target.id);
                });
            },
            {
                rootMargin: "-30% 0px -55% 0px",
                threshold: 0.01
            }
        );

    sections.forEach(section => primaryNavigationObserver.observe(section));
}


/* =========================================================
   20. PRODUCT HELPERS
========================================================= */

/**
 * Return active products belonging to a category.
 *
 * @param {string} categoryId
 * @returns {Array}
 */

function isAvailableProduct(product) {
    return product && product.active !== false && menuCategories.some(category => category.id === product.category && category.active !== false);
}

function getProductsByCategory(categoryId, filtered = false) {
    const items = menuProducts.filter(product => product.category === categoryId && isAvailableProduct(product) && (!filtered || !window.RomanoMenuExperience || window.RomanoMenuExperience.matches(product)));
    return filtered && window.RomanoMenuExperience ? window.RomanoMenuExperience.sort(items) : items;
}

function getFeaturedProducts() { return menuProducts.filter(product => product.featured === true && isAvailableProduct(product)); }
function getProductById(productId) { return menuProducts.find(product => product.id === productId && isAvailableProduct(product)); }


/* =========================================================
   21. FORMATTING HELPERS
========================================================= */

/**
 * Format product price.
 *
 * @param {number} price
 * @returns {string}
 */

function formatPrice(price) {

    const numericPrice =
        Number(price);


    if (
        !Number.isFinite(numericPrice) ||
        numericPrice <= 0
    ) {

        return "";

    }


    const language = window.ROMANO_I18N?.language || "fa";
    if (window.OnlineMenuMoney?.formatCatalog) {
        return window.OnlineMenuMoney.formatCatalog(numericPrice, {
            currency: restaurantConfig?.currency,
            language
        });
    }
    const locale = language === "en" ? "en-US" : language === "tr" ? "tr-TR" : language === "ar" ? "ar" : "fa-IR";
    const currencyCode = String(restaurantConfig?.currency || "").toUpperCase();
    if (/^[A-Z]{3}$/.test(currencyCode) && !["IRR", "IRT"].includes(currencyCode)) {
        try { return new Intl.NumberFormat(locale, { style: "currency", currency: currencyCode }).format(numericPrice); } catch (_) {}
    }
    const currencyLabel = window.ROMANO_I18N?.ui?.("currency") || " تومان";
    return new Intl.NumberFormat(locale).format(numericPrice) + currencyLabel;

}


/* =========================================================
   22. SECURITY HELPERS
========================================================= */

/**
 * Escape text before inserting into HTML.
 *
 * @param {*} value
 * @returns {string}
 */

function escapeHTML(value) {

    return String(value ?? "")
        .replaceAll(
            "&",
            "&amp;"
        )
        .replaceAll(
            "<",
            "&lt;"
        )
        .replaceAll(
            ">",
            "&gt;"
        )
        .replaceAll(
            '"',
            "&quot;"
        )
        .replaceAll(
            "'",
            "&#039;"
        );

}


/**
 * Escape attribute values.
 *
 * @param {*} value
 * @returns {string}
 */

function escapeAttribute(value) {

    return escapeHTML(
        value
    );

}


/* =========================================================
   23. CROSS-TAB DATA SYNC
========================================================= */

/*
 * If the Admin Panel is open in another browser tab/window
 * under the same origin, the customer menu can detect
 * localStorage changes automatically.
 *
 * This does NOT turn localStorage into a backend.
 * It simply improves the single-browser/same-origin MVP.
 */

window.addEventListener("storage", event => {
    if (menuDataMode !== "demo" || (event.key !== null && !Object.values(ROMANO_STORAGE_KEYS).includes(event.key))) return;
    refreshApplicationData();
    renderRestaurantInformation(); renderCategories(); renderFeaturedProducts(); renderMenuCategories(); renderNavigation();
    enhanceHorizontalScrollers(); initializeCategoryObserver(); initializePrimaryNavigationObserver();
    if (window.RomanoActiveProduct && !getProductById(window.RomanoActiveProduct.id)) closeProductModal();
    else if (window.RomanoActiveProduct) openProductModal(window.RomanoActiveProduct.id);
    window.dispatchEvent(new CustomEvent("romano:data-updated"));
});

/* =========================================================
   END OF APPLICATION
========================================================= */

/* =========================================================
   Rv4.3 — CUSTOMER EXPERIENCE LAYER (MERGED)
   
========================================================= */
/* =========================================================
   ROMANO Rv4.3 / UX+
   Progressive enhancements. Keeps the existing MVP logic intact.
========================================================= */
"use strict";

(() => {
    const ready = fn => {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", fn, { once: true });
        } else {
            fn();
        }
    };

    ready(() => {
        initSkipLink();
        initHeaderEffects();
        initReadingProgress();
        initMenuSearch();
        initCategoryRail();
        initBackToTop();
        initModalEnhancements();
        initDeepLinkProduct();
    });

    function initSkipLink() {
        // The link is present in the initial HTML, including before JavaScript boot.
        const link = document.querySelector(".rv4-skip-link");
        if (link) link.textContent = window.ROMANO_I18N?.ui?.("skipToMenu") || "رفتن به منو";
    }

    // Coalesce scroll/resize work to one update per paint; keep initial state synchronous.
    function frameUpdate(update) {
        let pending = false;
        return () => {
            if (pending) return;
            pending = true;
            requestAnimationFrame(() => { pending = false; update(); });
        };
    }

    function initHeaderEffects() {
        const header = document.querySelector(".site-header");
        if (!header) return;
        const update = () => header.classList.toggle("is-scrolled", window.scrollY > 18);
        update();
        window.addEventListener("scroll", frameUpdate(update), { passive: true });
    }

    function initReadingProgress() {
        const bar = document.createElement("div");
        bar.className = "rv4-top-progress";
        bar.setAttribute("aria-hidden", "true");
        document.body.appendChild(bar);

        const update = () => {
            const doc = document.documentElement;
            const max = doc.scrollHeight - window.innerHeight;
            const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
            bar.style.transform = `scaleX(${progress})`;
        };
        update();
        const schedule = frameUpdate(update);
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule, { passive: true });
    }

    function getProducts() {
        return Array.isArray(window.menuProducts) ? window.menuProducts : (typeof menuProducts !== "undefined" ? menuProducts : []);
    }

    function getCategories() {
        const categories = Array.isArray(window.menuCategories) ? window.menuCategories : (typeof menuCategories !== "undefined" ? menuCategories : []);
        return categories.map(category => window.ROMANO_I18N?.localizeCategory(category) || category);
    }

    function initMenuSearch() { window.RomanoMenuExperience?.init(); }
    function initCategoryRail() {} // Category filters are owned by menu-experience.js.

    function initBackToTop() {
        const button = document.createElement("button");
        button.className = "rv4-back-top";
        button.type = "button";
        button.setAttribute("aria-label", window.ROMANO_I18N?.ui?.("backToTop") || "بازگشت به بالای صفحه");
        button.innerHTML = "↑";
        document.body.appendChild(button);
        let previous = Math.max(0, window.scrollY), anchor = previous, direction = 0;
        const show = visible => {
            button.classList.toggle("is-visible", visible);
            button.tabIndex = visible ? 0 : -1;
            button.setAttribute("aria-hidden", String(!visible));
        };
        show(false);
        const update = () => {
            const y = Math.max(0, window.scrollY);
            const next = Math.sign(y - previous);
            if (next && next !== direction) { anchor = previous; direction = next; }
            if (y < window.innerHeight * .65 || direction > 0) show(false);
            else if (direction < 0 && anchor - y >= 12) show(true);
            previous = y;
        };
        window.addEventListener("scroll", frameUpdate(update), { passive: true });
        button.addEventListener("click", () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    }


    function initDeepLinkProduct() {
        const openFromHash = () => {
            if (menuDataMode === "loading") return;
            let hash;
            try { hash = decodeURIComponent(location.hash || ""); } catch (_) { return; }
            if (!hash.startsWith("#product-")) {
                if (DOM.productModal.classList.contains("is-open")) closeProductModal();
                return;
            }
            const id = hash.slice(9);
            if (getProductById(id)) openProductModal(id);
        };
        window.addEventListener("hashchange", openFromHash);
        window.addEventListener("romano:data-updated", openFromHash);
        openFromHash();
    }

    function initModalEnhancements() {
        const modal = document.querySelector(".product-modal");
        const content = modal?.querySelector(".modal-content");
        if (!modal || !content || document.querySelector(".rv4-modal-actions")) return;
        const actions = document.createElement("div");
        actions.className = "rv4-modal-actions";
        actions.innerHTML = `
            <button class="rv4-modal-action" type="button" data-rv4-share></button>
            <button class="rv4-modal-action" type="button" data-rv4-copy></button>
        `;
        content.appendChild(actions);

        // Labels are written from the current language, and rewritten whenever it changes
        // (the buttons are created once, so they must not capture the language at creation time).
        const labelShare = actions.querySelector("[data-rv4-share]");
        const labelCopy = actions.querySelector("[data-rv4-copy]");
        const applyActionLabels = () => {
            labelShare.setAttribute("aria-label",window.ROMANO_I18N?.ui?.("share") || "اشتراک‌گذاری");
            labelCopy.setAttribute("aria-label",window.ROMANO_I18N?.ui?.("copyLink") || "کپی لینک");
            labelShare.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 12 10-6M7 12l10 6"/><circle cx="5" cy="12" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="19" cy="19" r="2.5"/></svg>';
            labelCopy.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
        };
        applyActionLabels();
        document.addEventListener("romano:language-changed", applyActionLabels);
        const getActiveProduct = () => {
            const product = window.RomanoActiveProduct;
            return product && product.id ? product : null;
        };
        const productUrl = product => {
            const url = new URL(location.href);
            // A product link is public; never forward table/session or payment callback data.
            const context = new URLSearchParams();
            for (const key of ["restaurant"]) {
                const value = url.searchParams.get(key);
                if (value) context.set(key, value);
            }
            url.search = context.toString();
            url.hash = `product-${encodeURIComponent(product.id)}`;
            return url.href;
        };

        // The core modal is the single source of truth. Do not cache the
        // selected product here: direct card clicks can bypass this wrapper.
        const originalOpen = window.openProductModal || (typeof openProductModal === "function" ? openProductModal : null);
        if (originalOpen && !window.__romanoRv4OpenWrapped) {
            window.openProductModal = (...args) => originalOpen(...args);
            window.__romanoRv4OpenWrapped = true;
        }

        actions.querySelector("[data-rv4-share]").addEventListener("click", async () => {
            const product = getActiveProduct();
            if (!product) return;
            const shareData = { title: `RAMEN | ${product.name}`, text: product.description || product.name, url: productUrl(product) };
            if (typeof navigator.share === "function") {
                try { await navigator.share(shareData); return; }
                catch (error) { if (error?.name === "AbortError") return; }
            }
            await copyProductLink(product, shareData.url);
        });
        actions.querySelector("[data-rv4-copy]").addEventListener("click", async () => {
            const product = getActiveProduct();
            if (!product) return;
            await copyProductLink(product, productUrl(product));
        });

        let copyTimer;
        const copyFailure = {fa:"کپی نشد؛ دوباره تلاش کنید", ar:"تعذر النسخ؛ حاول مجددًا", en:"Copy failed; try again", tr:"Kopyalanamadı; tekrar deneyin"};
        const status = document.createElement("span");
        status.className = "sr-only";
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        actions.appendChild(status);
        const resetCopyFeedback = () => {
            clearTimeout(copyTimer);
            status.textContent = "";
            applyActionLabels();
        };
        document.addEventListener("romano:product-opened", resetCopyFeedback);
        document.addEventListener("romano:language-changed", resetCopyFeedback);

        async function copyProductLink(product, url) {
            const copied = await copyText(url);
            if (getActiveProduct()?.id !== product.id) return;
            clearTimeout(copyTimer);
            const language = window.ROMANO_I18N.language;
            const message = copied ? window.ROMANO_I18N.ui("copied") : copyFailure[language] || copyFailure.en;
            status.textContent = message;
            labelCopy.setAttribute("aria-label",message);
            copyTimer = setTimeout(resetCopyFeedback, 2200);
        }

        async function copyText(text) {
            if (navigator.clipboard?.writeText) {
                try { await navigator.clipboard.writeText(text); return true; }
                catch (_) { /* Clipboard may be denied; try the local fallback. */ }
            }
            const previous = document.activeElement;
            const helper = document.createElement("textarea");
            helper.value = text;
            helper.setAttribute("readonly", "");
            helper.tabIndex = -1;
            helper.style.position = "fixed";
            helper.style.opacity = "0";
            try {
                content.appendChild(helper);
                helper.focus({preventScroll:true});
                helper.select();
                return Boolean(document.execCommand("copy"));
            } catch (_) { return false; }
            finally {
                helper.remove();
                if (previous?.isConnected && !previous.closest("[inert]")) previous.focus({preventScroll:true});
            }
        }


    }

})();

/* =========================================================
   ROMANO Rv4.3 — EDITORIAL CONTENT LAYER
========================================================= */
(function () {
    "use strict";

    function getProducts() {
        if (Array.isArray(window.menuProducts)) return window.menuProducts;
        return typeof menuProducts !== "undefined" && Array.isArray(menuProducts) ? menuProducts : [];
    }

    if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
        navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(error => {
            console.warn("ROMANO service worker registration skipped:", error);
        });
    }


})();


