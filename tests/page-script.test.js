const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createElement() {
    const listeners = new Map();
    return {
        disabled: false,
        hidden: false,
        value: "",
        classList: { toggle() {} },
        addEventListener(name, callback) { listeners.set(name, callback); },
        querySelector() { return createElement(); },
        replaceChildren() {},
        setAttribute() {},
        append() {},
        focus() {},
        reset() {},
        listeners
    };
}

test("EmailJS is loaded on contact submission and initialized only once", async () => {
    const elements = new Map();
    const scripts = [];
    const window = {
        localStorage: { getItem() { return null; }, setItem() {} },
        fetch: async () => {},
        WeatherUtils: {
            requestJson() {},
            buildGeocodingUrl() {},
            normalizeLocations() {},
            buildForecastUrl() {},
            createRequestCache() {
                return { get: async (url) => ({}) };
            }
        }
    };
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, createElement());
            return elements.get(id);
        },
        createElement() {
            const script = createElement();
            script.addEventListener = (name, callback) => script.listeners.set(name, callback);
            return script;
        },
        head: {
            append(script) {
                scripts.push(script);
                window.emailjs = {
                    initCount: 0,
                    init() { this.initCount += 1; },
                    async sendForm() {}
                };
                queueMicrotask(() => script.listeners.get("load")());
            }
        }
    };
    const contactForm = document.getElementById("contact-form");
    const submit = createElement();
    contactForm.querySelector = () => submit;
    const context = vm.createContext({ window, document, navigator: {} });
    const source = fs.readFileSync(path.join(__dirname, "..", "AlterOfEgos_Webpage.script.js"), "utf8");

    vm.runInContext(source, context);
    assert.equal(scripts.length, 0);

    const submitHandler = contactForm.listeners.get("submit");
    const event = { preventDefault() {} };
    await submitHandler(event);
    await submitHandler(event);

    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, "https://cdn.jsdelivr.net/npm/@emailjs/browser@4.4.1/dist/email.min.js");
    assert.equal(scripts[0].integrity, "sha384-SALc35EccAf6RzGw4iNsyj7kTPr33K7RoGzYu+7heZhT8s0GZouafRiCg1qy44AS");
    assert.equal(scripts[0].crossOrigin, "anonymous");
    assert.equal(window.emailjs.initCount, 1);
});

test("hero image is prioritized and has stable intrinsic dimensions", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

    assert.match(html, /<link rel="preload" as="image" href="assets\/profile\.webp"[^>]*fetchpriority="high"/);
    assert.match(html, /<img src="assets\/profile\.webp"[^>]*width="768"[^>]*height="1365"[^>]*loading="eager"[^>]*fetchpriority="high"/);
});

test("hero pointer effect is disabled for reduced-motion users", () => {
    const hero = {
        listeners: new Map(),
        addEventListener(name, callback) { this.listeners.set(name, callback); }
    };
    const elements = new Map([["hero", hero]]);
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, createElement());
            return elements.get(id);
        },
        createElement() { return createElement(); },
        head: { append() {} }
    };
    const window = {
        localStorage: { getItem() { return null; }, setItem() {} },
        fetch: async () => {},
        matchMedia: (query) => ({
            matches: query === "(pointer: fine)" || query === "(prefers-reduced-motion: reduce)"
        }),
        addEventListener() {},
        WeatherUtils: { createRequestCache() { return { get: async () => ({}) }; } }
    };
    const source = fs.readFileSync(path.join(__dirname, "..", "AlterOfEgos_Webpage.script.js"), "utf8");
    vm.runInContext(source, vm.createContext({ window, document, navigator: {} }));

    assert.equal(hero.listeners.size, 0);
});

test("release page includes launch metadata and avoids persistent-motion defaults", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
    const css = fs.readFileSync(path.join(__dirname, "..", "AlterOfEgos_Webpage_styles.css"), "utf8");

    assert.match(html, /<meta name="text-scale" content="scale">/);
    assert.match(html, /<link rel="icon" href="assets\/profile\.webp" type="image\/webp">/);
    assert.match(html, /<link rel="preconnect" href="https:\/\/api\.open-meteo\.com">/);
    assert.match(html, /class="live-wallpaper"/);
    assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*\.portrait-ring[\s\S]*animation: slow-spin 18s linear infinite/);
    assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*wallpaper-drift-one/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*button,[\s\S]*\.social-button[\s\S]*transition: none/);
    assert.doesNotMatch(css, /animation-duration:\s*0\.01ms/);
});

test("hero pointer effect caches geometry and coalesces frame updates", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "AlterOfEgos_Webpage.script.js"), "utf8");
    const heroListeners = new Map();
    let queuedFrame = null;
    let rectReads = 0;
    let heroStyleWrites = 0;
    const hero = {
        listeners: heroListeners,
        addEventListener(name, callback) { heroListeners.set(name, callback); },
        getBoundingClientRect() {
            rectReads += 1;
            return { left: 10, top: 20, width: 100, height: 100 };
        },
        style: {
            setProperty() { heroStyleWrites += 1; }
        }
    };
    const elements = new Map([["hero", hero]]);
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, createElement());
            return elements.get(id);
        },
        createElement() { return createElement(); },
        head: { append() {} }
    };
    const windowListeners = new Map();
    const window = {
        localStorage: { getItem() { return null; }, setItem() {} },
        fetch: async () => {},
        matchMedia: (query) => ({ matches: query === "(pointer: fine)" }),
        requestAnimationFrame(callback) {
            queuedFrame = callback;
            return 1;
        },
        addEventListener(name, callback) { windowListeners.set(name, callback); },
        WeatherUtils: {
            createRequestCache() { return { get: async () => ({}) }; }
        }
    };
    const context = vm.createContext({ window, document, navigator: {} });
    vm.runInContext(source, context);

    heroListeners.get("pointerenter")();
    assert.equal(rectReads, 1);

    heroListeners.get("pointermove")({ clientX: 35, clientY: 45 });
    heroListeners.get("pointermove")({ clientX: 60, clientY: 70 });
    assert.equal(queuedFrame !== null, true);
    queuedFrame();

    assert.equal(rectReads, 1);
    assert.equal(heroStyleWrites, 2);
});
