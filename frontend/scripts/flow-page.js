// What render-flow.mjs serves in place of the website's demo.js: the whole panel, as it starts in a home, with the browser's
// own storage (a picture's settings are put there before the page loads).
//   ?lang=de  the panel's language   ?edit=0  someone who may not edit
import "./frame.js";
import { makeFakeHass } from "./fake-hass.js";

const params = new URLSearchParams(location.search);
const json = (url) => fetch(url).then((r) => r.json());
const lang = params.get("lang") ?? "en";
const [plan, build, texts] = await Promise.all([json("scene.json"), json("static/build.json"), json(`i18n/${lang}.json`)]);
const fake = makeFakeHass(plan, build, { canEdit: params.get("edit") !== "0", dark: document.documentElement.dataset.look !== "day", language: texts.pack ? texts.lang : "en", strings: texts.pack ? await json(`lang/${texts.pack}.json`) : {} });
await import(`./static/home-3d-app.js?v=${build.build}`);
await customElements.whenDefined("home-3d-panel");
if (localStorage.getItem("home3d.heat") === null) localStorage.setItem("home3d.heat", "none");
const panel = document.createElement("home-3d-panel");
const small = matchMedia("(max-width: 700px)");
Object.assign(panel, { panel: { config: {} }, hass: fake.hass, narrow: small.matches, route: { prefix: "/home_3d", path: "" } });
document.body.append(panel);
fake.subscribe((hass) => (panel.hass = hass));
small.addEventListener("change", () => (panel.narrow = small.matches));
window.home3dDemo = { fake, panel };
document.documentElement.dataset.ready = "1";
document.getElementById("status").textContent = "";
