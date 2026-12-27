var Yr={type:"none",pitch:35,overhang:.4},is={wall_exterior:.24,wall_interior:.12,grid:.05,north:0,roof:{...Yr}};var Qe=new Set(["lamp_ceiling","lamp_fan","lamp_downlight","lamp_spot","lamp_panel","lamp_pendant","lamp_floor","lamp_uplight","lamp_table","lamp_wall","led_strip","lamp_bollard","lamp_garden"]);function ee(n){return Qe.has(n)||!!tn(n)?.light}var Xr=new Set([...Qe,"radiator","ac_unit","awning","robot_vacuum","inverter","home_battery","wallbox","meter","pool_pump","pool_heat_pump","pool_dosing","tv_board","tv_wall","neon_sign","desk","fridge","fridge_smart","stove","kitchen_tall","dishwasher","washer","dryer","kitchen","island","sink"]);function H(n,t){let e=!1;for(let r=0,i=t.length-1;r<t.length;i=r++){let[o,s]=t[r],[a,l]=t[i];s>n[1]!=l>n[1]&&n[0]<(a-o)*(n[1]-s)/(l-s)+o&&(e=!e)}return e}var ne=new Map,Zr=new Map,rn=new Map;var en=0;function Jr(n){return Zr.get(n)??n}function Qr(n){return Array.isArray(n.parts)}function on(n){return n.startsWith("pack:")}var ti={meter:"meter",consumer_unit:"meter",energy_monitor:"meter",inverter:"inverter",home_battery:"home_battery",power_station:"home_battery",ev_charger:"wallbox",solar_panel:"solar"},nn=new Map;function rt(n){let t=nn.get(n);if(t&&t.v===en)return t.role;let e=ei(n);return nn.set(n,{v:en,role:e}),e}function ei(n){if(n==="meter"||n==="inverter"||n==="home_battery"||n==="wallbox")return n;let t=X(n),e=t?.family?ti[t.family]??(/^ev_charger_/.test(t.family)?"wallbox":null):null;return e==="meter"&&(t.tags??[]).some(r=>/^(gas|water)$/i.test(r))?null:e}function tn(n){if(!on(n))return;let t=ne.get(n);return rn.get(n)??(t&&Qr(t)?t:void 0)}function X(n){if(on(n))return rn.get(n)??ne.get(n)??ne.get(Jr(n))}var sn="grid",re="none",ni="meter",ri=n=>n&&n!=="none"?n:null;function an(n){return n.floors.flatMap(t=>t.furniture.filter(e=>rt(e.type)==="meter").map(e=>({floor:t,item:e})))}function ln(n){let t=an(n).filter(({item:a})=>a.fed_by!==re);if(!t.length){let a=an(n).length?null:n.energy.meter;return a?[{id:ni,item:null,floorId:a.floor_id,x:a.x,z:a.z,parent:null,sensor:null,invert:!1}]:[]}let e=new Set(t.map(({item:a})=>a.id)),r=(t.find(({item:a})=>!a.fed_by||a.fed_by===sn)??t[0]).item.id,i=new Set;for(let a of n.energy.circuits??[])a.board&&i.add(a.board);for(let a of n.floors)for(let l of[...a.furniture,...a.placements])l.board&&i.add(l.board);let o=t.filter(({item:a})=>a.id===r||a.fed_by||i.has(a.id)),s=new Map(o.map(({item:a})=>[a.id,a.id===r||a.fed_by===sn?null:a.fed_by&&e.has(a.fed_by)&&a.fed_by!==a.id?a.fed_by:r]));for(let a of[...s.keys()]){s.get(a)&&!s.has(s.get(a))&&s.set(a,r);let l=new Set([a]);for(let u=s.get(a);u;u=s.get(u)){if(l.has(u)){s.set(a,a===r?null:r);break}l.add(u)}}return o.map(({floor:a,item:l})=>({id:l.id,item:l,floorId:a.id,x:l.x,z:l.z,parent:s.get(l.id)??null,sensor:ri(l.power),invert:!!l.feed_invert})).sort((a,l)=>+(l.id===r)-+(a.id===r))}var ii=new Set(["wheelie_bin","recycling_box","food_caddy"]),oi=new Set(["bin","wheelie bin","recycling box","kerbside box","food caddy","bin day"]),si=/pedal|kitchen bin|bathroom bin|shredder|laundry|toy|bread|pull.?out/,un=new Set(["mailbox","letterbox","letter box","post box","postbox","parcel box"]);function ai(n){if(n.vehicle)return"car";let t=n.family??"",e=(n.tags??[]).map(i=>i.toLowerCase()),r=(...i)=>i.some(o=>e.includes(o));return n.electric?e.some(i=>un.has(i))?"mailbox":/dishwasher/.test(t)||r("dishwasher")?"dishwasher":/(^|_)(washing_machine|washer_dryer)$/.test(t)||r("washing machine","washer")?"washer":/(^|_)tumble_dryer$/.test(t)||r("tumble dryer","clothes dryer")?"dryer":/(^|_)(fridge|freezer|wine_cooler)$/.test(t)||r("fridge","freezer","refrigerator","drinks fridge","wine fridge")?"fridge":null:ii.has(t)||e.some(i=>oi.has(i))&&![t,...e].some(i=>si.test(i))?"waste_bin":e.some(i=>un.has(i))?"mailbox":null}var cn=new WeakMap;function li(n){if(n==="fridge_smart")return"fridge";let t=X(n);if(!t)return n;let e=cn.get(t);return e===void 0&&cn.set(t,e=ai(t)),e??n}function dn(n){let t=li(n);return t==="washer"||t==="dryer"||t==="dishwasher"}var xs=15*6e4;var di=/^(binary_sensor|schedule|input_boolean|switch)\./;function pi(n){return/off[\s_-]?peak|night|cheap|low|economy|e7/i.test(n)}function mi(n,t,e){if(di.test(e))return t?.state==="on";let r=t?.state;if(!r||r==="unavailable"||r==="unknown")return!1;let i=n.cheap_states??[];return i.length?i.some(o=>o.toLowerCase()===r.toLowerCase()):pi(r)}function pn(n,t,e){let r=`${e??""}/kWh`,i=o=>{if(typeof o=="number")return Number.isFinite(o)?{value:o,unit:r}:null;let s=o&&o!=="none"?t[o]:void 0,a=Number(s?.state);return s&&s.state!==""&&Number.isFinite(a)?{value:a,unit:String(s.attributes.unit_of_measurement||r)}:null};if(n.price_mode==="split"){let o=n.rate_entity,s=!!o&&o!=="none"&&mi(n,t[o],o);return i(s?n.price_cheap:n.price_peak)}return n.tariff?i(n.tariff):i(n.price_fixed)}function ie(n,t){return n===null?t:t===null?n:n+t}function fi(n,t){return(t.systems??[]).map(e=>{let r=e.battery_soc?Number(n.states[e.battery_soc]?.state):NaN,i=e.solar?$(n.states[e.solar]):null;return{id:e.id,name:e.name,inverter:e.inverter??null,grid:e.grid?$(n.states[e.grid],e.grid_invert):null,solar:i===null?null:Math.max(0,i),battery:e.battery?$(n.states[e.battery],e.battery_invert):null,soc:Number.isFinite(r)?r:null}})}function gi(n){let t=new Map,e=new Set(n.map(r=>r.powerEntity));for(let r of n)r.circuit&&r.circuit!==r.powerEntity&&e.has(r.circuit)&&t.set(r.circuit,(t.get(r.circuit)??0)+r.power);return n.map(r=>Math.max(0,r.power-(t.get(r.powerEntity)??0)))}var vt=n=>n&&n!=="none"?n:null;function oe(n,t=e=>vt(e.power)){let e={grid:null,gridExport:null,solar:[],battery:[],charge:[],batteries:[],suns:[],soc:[],feeds:[]},r=new Set(ln(n).slice(1).map(i=>i.id));for(let i of n.floors)for(let o of i.furniture){let s=t(o),a=rt(o.type);if(a==="meter"&&(r.has(o.id)||o.fed_by===re))s&&e.feeds.push(s);else if(a==="meter")e.grid??=s,e.gridExport??=vt(o.export);else if((a==="inverter"||a==="solar")&&s)e.solar.includes(s)||e.solar.push(s),e.suns.push({id:o.id,power:s});else if(a==="home_battery"){s&&!e.battery.includes(s)&&e.battery.push(s);let l=vt(o.charge);l&&!e.charge.includes(l)&&e.charge.push(l),(s||l)&&e.batteries.push({id:o.id,power:s,charge:l});let u=vt(o.soc);u&&!e.soc.includes(u)&&e.soc.push(u)}}return e}function $(n,t=!1){if(!n)return null;let e=Number(n.state);if(!Number.isFinite(e))return null;let r=e*hi(n.attributes.unit_of_measurement);return t?-r:r}function hi(n){switch(typeof n=="string"?n.trim():""){case"mW":return .001;case"kW":return 1e3;case"MW":return 1e6;case"GW":return 1e9;case"TW":return 1e12;default:return 1}}function bi(n,t,e,r){let i=(t.settings.roof.strings??[]).filter(o=>(e===void 0||o.inverter===e)&&!(o.inverter&&r?.has(o.inverter))&&o.entity&&o.entity!=="none").map(o=>$(n.states[o.entity])).filter(o=>o!==null);return i.length?i.reduce((o,s)=>o+Math.max(0,s),0):null}function yi(n,t){let e=n.settings.roof.strings??[];return(n.settings.roof.solar??[]).filter(r=>!!r.entity&&r.entity!=="none"&&!t.has(e.find(i=>i.id===r.string)?.inverter??""))}function _i(n,t){return t===null?n:n===null||Math.max(0,n)<5&&t>50?t:n}function mn(n,t,e,r=oe(t)){let i=t.energy,o=i.grid??r.grid,s=o?$(n.states[o],i.grid_invert):null;if(!i.grid&&r.gridExport){let v=Math.max(0,$(n.states[r.gridExport])??0);(s!==null||!o||v>0)&&(s=Math.max(0,s??0)-v)}let a=i.solar?$(n.states[i.solar]):null;if(!i.solar&&r.solar.length){let v=r.solar.map(S=>$(n.states[S])).filter(S=>S!==null);a=v.length?v.reduce((S,P)=>S+P,0):null}let l=new Set((i.systems??[]).filter(v=>v.solar&&v.inverter).map(v=>v.inverter)),u=bi(n,t,void 0,l),c=u===null?yi(t,l):[],p=[...new Set(c.map(v=>v.entity))].map(v=>$(n.states[v])).filter(v=>v!==null),d=u??(p.length?p.reduce((v,S)=>v+Math.max(0,S),0):null),g=a;a=_i(a,d);let f=i.battery?$(n.states[i.battery],i.battery_invert):null;if(!i.battery&&r.batteries.length){let v=r.batteries.map(S=>{if(S.charge){let P=S.power?Math.max(0,$(n.states[S.power])??0):0,te=Math.max(0,$(n.states[S.charge])??0);return P-te}return S.power?$(n.states[S.power],i.battery_invert):null}).filter(S=>S!==null);f=v.length?v.reduce((S,P)=>S+P,0):null}let y=(i.battery_soc?[i.battery_soc]:r.soc).map(v=>Number(n.states[v]?.state)).filter(v=>Number.isFinite(v)),_=fi(n,i),k=!!o&&s===null||(i.systems??[]).some((v,S)=>!!v.grid&&_[S].grid===null);for(let v of _)s=ie(s,v.grid),a=ie(a,v.solar),f=ie(f,v.battery),v.soc!==null&&y.push(v.soc);let h=y.length?y.reduce((v,S)=>v+S,0)/y.length:NaN,b=i.tariff?n.states[i.tariff]:void 0,M=Number(b?.state),E=i.consumption?$(n.states[i.consumption]):null;E!==null?E=Math.max(0,E):k?E=null:s!==null||a!==null||f!==null?E=Math.max(0,(s??0)+Math.max(0,a??0)+(f??0)):e.length&&(E=gi(e).reduce((v,S)=>v+S,0));let T=[],yt=n.states["sun.sun"]?.state!=="below_horizon",Ye=v=>t.floors.some(S=>S.furniture.some(P=>(rt(P.type)??P.type)===v)),Xe=(v,S,P,te)=>{let nt=S.filter(_t=>_t.power&&$(n.states[_t.power])===null).map(_t=>_t.id);P&&nt.length&&nt.length<S.length?T.push({source:v,dead:!0,some:{ids:nt,all:S.length}}):(nt.length||!P&&te)&&T.push({source:v,dead:nt.length>0})},Ze=c.map(v=>({id:v.id,power:v.entity})),Je=i.solar?[{id:i.solar,power:i.solar}]:r.suns;return yt&&u===null&&Xe("solar",p.length&&a!==g?Ze:Je.length?Je:Ze,a!==null,!!t.settings.roof.solar?.length||Ye("solar")),Xe("battery",i.battery?[{id:i.battery,power:i.battery}]:r.batteries.map(v=>({id:v.id,power:v.power??v.charge})),f!==null,Ye("home_battery")),(s===null||k)&&T.push({source:"grid",dead:k}),{grid:s,solar:a===null?null:Math.max(0,a),battery:f,soc:Number.isFinite(h)?h:null,tariff:i.rates_from==="sensors"?pn(i,n.states,n.config?.currency):b&&Number.isFinite(M)?{value:M,unit:String(b.attributes.unit_of_measurement??"")}:null,consumption:E,..._.length?{systems:_}:{},...T.some(v=>v.dead||v.source!=="grid")?{unread:T}:{}}}var wt=globalThis,xt=wt.ShadowRoot&&(wt.ShadyCSS===void 0||wt.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,se=Symbol(),fn=new WeakMap,it=class{constructor(t,e,r){if(this._$cssResult$=!0,r!==se)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=t,this.t=e}get styleSheet(){let t=this.o,e=this.t;if(xt&&t===void 0){let r=e!==void 0&&e.length===1;r&&(t=fn.get(e)),t===void 0&&((this.o=t=new CSSStyleSheet).replaceSync(this.cssText),r&&fn.set(e,t))}return t}toString(){return this.cssText}},ot=n=>new it(typeof n=="string"?n:n+"",void 0,se),st=(n,...t)=>{let e=n.length===1?n[0]:t.reduce((r,i,o)=>r+(s=>{if(s._$cssResult$===!0)return s.cssText;if(typeof s=="number")return s;throw Error("Value passed to 'css' function must be a 'css' function result: "+s+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(i)+n[o+1],n[0]);return new it(e,n,se)},gn=(n,t)=>{if(xt)n.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let e of t){let r=document.createElement("style"),i=wt.litNonce;i!==void 0&&r.setAttribute("nonce",i),r.textContent=e.cssText,n.appendChild(r)}},ae=xt?n=>n:n=>n instanceof CSSStyleSheet?(t=>{let e="";for(let r of t.cssRules)e+=r.cssText;return ot(e)})(n):n;var{is:vi,defineProperty:wi,getOwnPropertyDescriptor:xi,getOwnPropertyNames:ki,getOwnPropertySymbols:Si,getPrototypeOf:Mi}=Object,kt=globalThis,hn=kt.trustedTypes,Ei=hn?hn.emptyScript:"",Ai=kt.reactiveElementPolyfillSupport,at=(n,t)=>n,le={toAttribute(n,t){switch(t){case Boolean:n=n?Ei:null;break;case Object:case Array:n=n==null?n:JSON.stringify(n)}return n},fromAttribute(n,t){let e=n;switch(t){case Boolean:e=n!==null;break;case Number:e=n===null?null:Number(n);break;case Object:case Array:try{e=JSON.parse(n)}catch{e=null}}return e}},yn=(n,t)=>!vi(n,t),bn={attribute:!0,type:String,converter:le,reflect:!1,useDefault:!1,hasChanged:yn};Symbol.metadata??=Symbol("metadata"),kt.litPropertyMetadata??=new WeakMap;var N=class extends HTMLElement{static addInitializer(t){this._$Ei(),(this.l??=[]).push(t)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(t,e=bn){if(e.state&&(e.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(t)&&((e=Object.create(e)).wrapped=!0),this.elementProperties.set(t,e),!e.noAccessor){let r=Symbol(),i=this.getPropertyDescriptor(t,r,e);i!==void 0&&wi(this.prototype,t,i)}}static getPropertyDescriptor(t,e,r){let{get:i,set:o}=xi(this.prototype,t)??{get(){return this[e]},set(s){this[e]=s}};return{get:i,set(s){let a=i?.call(this);o?.call(this,s),this.requestUpdate(t,a,r)},configurable:!0,enumerable:!0}}static getPropertyOptions(t){return this.elementProperties.get(t)??bn}static _$Ei(){if(this.hasOwnProperty(at("elementProperties")))return;let t=Mi(this);t.finalize(),t.l!==void 0&&(this.l=[...t.l]),this.elementProperties=new Map(t.elementProperties)}static finalize(){if(this.hasOwnProperty(at("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(at("properties"))){let e=this.properties,r=[...ki(e),...Si(e)];for(let i of r)this.createProperty(i,e[i])}let t=this[Symbol.metadata];if(t!==null){let e=litPropertyMetadata.get(t);if(e!==void 0)for(let[r,i]of e)this.elementProperties.set(r,i)}this._$Eh=new Map;for(let[e,r]of this.elementProperties){let i=this._$Eu(e,r);i!==void 0&&this._$Eh.set(i,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(t){let e=[];if(Array.isArray(t)){let r=new Set(t.flat(1/0).reverse());for(let i of r)e.unshift(ae(i))}else t!==void 0&&e.push(ae(t));return e}static _$Eu(t,e){let r=e.attribute;return r===!1?void 0:typeof r=="string"?r:typeof t=="string"?t.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(t=>this.enableUpdating=t),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(t=>t(this))}addController(t){(this._$EO??=new Set).add(t),this.renderRoot!==void 0&&this.isConnected&&t.hostConnected?.()}removeController(t){this._$EO?.delete(t)}_$E_(){let t=new Map,e=this.constructor.elementProperties;for(let r of e.keys())this.hasOwnProperty(r)&&(t.set(r,this[r]),delete this[r]);t.size>0&&(this._$Ep=t)}createRenderRoot(){let t=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return gn(t,this.constructor.elementStyles),t}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(t=>t.hostConnected?.())}enableUpdating(t){}disconnectedCallback(){this._$EO?.forEach(t=>t.hostDisconnected?.())}attributeChangedCallback(t,e,r){this._$AK(t,r)}_$ET(t,e){let r=this.constructor.elementProperties.get(t),i=this.constructor._$Eu(t,r);if(i!==void 0&&r.reflect===!0){let o=(r.converter?.toAttribute!==void 0?r.converter:le).toAttribute(e,r.type);this._$Em=t,o==null?this.removeAttribute(i):this.setAttribute(i,o),this._$Em=null}}_$AK(t,e){let r=this.constructor,i=r._$Eh.get(t);if(i!==void 0&&this._$Em!==i){let o=r.getPropertyOptions(i),s=typeof o.converter=="function"?{fromAttribute:o.converter}:o.converter?.fromAttribute!==void 0?o.converter:le;this._$Em=i;let a=s.fromAttribute(e,o.type);this[i]=a??this._$Ej?.get(i)??a,this._$Em=null}}requestUpdate(t,e,r,i=!1,o){if(t!==void 0){let s=this.constructor;if(i===!1&&(o=this[t]),r??=s.getPropertyOptions(t),!((r.hasChanged??yn)(o,e)||r.useDefault&&r.reflect&&o===this._$Ej?.get(t)&&!this.hasAttribute(s._$Eu(t,r))))return;this.C(t,e,r)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(t,e,{useDefault:r,reflect:i,wrapped:o},s){r&&!(this._$Ej??=new Map).has(t)&&(this._$Ej.set(t,s??e??this[t]),o!==!0||s!==void 0)||(this._$AL.has(t)||(this.hasUpdated||r||(e=void 0),this._$AL.set(t,e)),i===!0&&this._$Em!==t&&(this._$Eq??=new Set).add(t))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let t=this.scheduleUpdate();return t!=null&&await t,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[i,o]of this._$Ep)this[i]=o;this._$Ep=void 0}let r=this.constructor.elementProperties;if(r.size>0)for(let[i,o]of r){let{wrapped:s}=o,a=this[i];s!==!0||this._$AL.has(i)||a===void 0||this.C(i,void 0,o,a)}}let t=!1,e=this._$AL;try{t=this.shouldUpdate(e),t?(this.willUpdate(e),this._$EO?.forEach(r=>r.hostUpdate?.()),this.update(e)):this._$EM()}catch(r){throw t=!1,this._$EM(),r}t&&this._$AE(e)}willUpdate(t){}_$AE(t){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(t)),this.updated(t)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(t){return!0}update(t){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(t){}firstUpdated(t){}};N.elementStyles=[],N.shadowRootOptions={mode:"open"},N[at("elementProperties")]=new Map,N[at("finalized")]=new Map,Ai?.({ReactiveElement:N}),(kt.reactiveElementVersions??=[]).push("2.1.2");var ce=globalThis,_n=n=>n,St=ce.trustedTypes,vn=St?St.createPolicy("lit-html",{createHTML:n=>n}):void 0,de="$lit$",I=`lit$${Math.random().toFixed(9).slice(2)}$`,pe="?"+I,Ri=`<${pe}>`,B=document,ut=()=>B.createComment(""),ct=n=>n===null||typeof n!="object"&&typeof n!="function",me=Array.isArray,En=n=>me(n)||typeof n?.[Symbol.iterator]=="function",ue=`[ 	
\f\r]`,lt=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,wn=/-->/g,xn=/>/g,W=RegExp(`>|${ue}(?:([^\\s"'>=/]+)(${ue}*=${ue}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),kn=/'/g,Sn=/"/g,An=/^(?:script|style|textarea|title)$/i,fe=n=>(t,...e)=>({_$litType$:n,strings:t,values:e}),x=fe(1),Rn=fe(2),oa=fe(3),U=Symbol.for("lit-noChange"),w=Symbol.for("lit-nothing"),Mn=new WeakMap,V=B.createTreeWalker(B,129);function $n(n,t){if(!me(n)||!n.hasOwnProperty("raw"))throw Error("invalid template strings array");return vn!==void 0?vn.createHTML(t):t}var Tn=(n,t)=>{let e=n.length-1,r=[],i,o=t===2?"<svg>":t===3?"<math>":"",s=lt;for(let a=0;a<e;a++){let l=n[a],u,c,p=-1,d=0;for(;d<l.length&&(s.lastIndex=d,c=s.exec(l),c!==null);)d=s.lastIndex,s===lt?c[1]==="!--"?s=wn:c[1]!==void 0?s=xn:c[2]!==void 0?(An.test(c[2])&&(i=RegExp("</"+c[2],"g")),s=W):c[3]!==void 0&&(s=W):s===W?c[0]===">"?(s=i??lt,p=-1):c[1]===void 0?p=-2:(p=s.lastIndex-c[2].length,u=c[1],s=c[3]===void 0?W:c[3]==='"'?Sn:kn):s===Sn||s===kn?s=W:s===wn||s===xn?s=lt:(s=W,i=void 0);let g=s===W&&n[a+1].startsWith("/>")?" ":"";o+=s===lt?l+Ri:p>=0?(r.push(u),l.slice(0,p)+de+l.slice(p)+I+g):l+I+(p===-2?a:g)}return[$n(n,o+(n[e]||"<?>")+(t===2?"</svg>":t===3?"</math>":"")),r]},dt=class n{constructor({strings:t,_$litType$:e},r){let i;this.parts=[];let o=0,s=0,a=t.length-1,l=this.parts,[u,c]=Tn(t,e);if(this.el=n.createElement(u,r),V.currentNode=this.el.content,e===2||e===3){let p=this.el.content.firstChild;p.replaceWith(...p.childNodes)}for(;(i=V.nextNode())!==null&&l.length<a;){if(i.nodeType===1){if(i.hasAttributes())for(let p of i.getAttributeNames())if(p.endsWith(de)){let d=c[s++],g=i.getAttribute(p).split(I),f=/([.?@])?(.*)/.exec(d);l.push({type:1,index:o,name:f[2],strings:g,ctor:f[1]==="."?Et:f[1]==="?"?At:f[1]==="@"?Rt:j}),i.removeAttribute(p)}else p.startsWith(I)&&(l.push({type:6,index:o}),i.removeAttribute(p));if(An.test(i.tagName)){let p=i.textContent.split(I),d=p.length-1;if(d>0){i.textContent=St?St.emptyScript:"";for(let g=0;g<d;g++)i.append(p[g],ut()),V.nextNode(),l.push({type:2,index:++o});i.append(p[d],ut())}}}else if(i.nodeType===8)if(i.data===pe)l.push({type:2,index:o});else{let p=-1;for(;(p=i.data.indexOf(I,p+1))!==-1;)l.push({type:7,index:o}),p+=I.length-1}o++}}static createElement(t,e){let r=B.createElement("template");return r.innerHTML=t,r}};function K(n,t,e=n,r){if(t===U)return t;let i=r!==void 0?e._$Co?.[r]:e._$Cl,o=ct(t)?void 0:t._$litDirective$;return i?.constructor!==o&&(i?._$AO?.(!1),o===void 0?i=void 0:(i=new o(n),i._$AT(n,e,r)),r!==void 0?(e._$Co??=[])[r]=i:e._$Cl=i),i!==void 0&&(t=K(n,i._$AS(n,t.values),i,r)),t}var Mt=class{constructor(t,e){this._$AV=[],this._$AN=void 0,this._$AD=t,this._$AM=e}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(t){let{el:{content:e},parts:r}=this._$AD,i=(t?.creationScope??B).importNode(e,!0);V.currentNode=i;let o=V.nextNode(),s=0,a=0,l=r[0];for(;l!==void 0;){if(s===l.index){let u;l.type===2?u=new Z(o,o.nextSibling,this,t):l.type===1?u=new l.ctor(o,l.name,l.strings,this,t):l.type===6&&(u=new $t(o,this,t)),this._$AV.push(u),l=r[++a]}s!==l?.index&&(o=V.nextNode(),s++)}return V.currentNode=B,i}p(t){let e=0;for(let r of this._$AV)r!==void 0&&(r.strings!==void 0?(r._$AI(t,r,e),e+=r.strings.length-2):r._$AI(t[e])),e++}},Z=class n{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(t,e,r,i){this.type=2,this._$AH=w,this._$AN=void 0,this._$AA=t,this._$AB=e,this._$AM=r,this.options=i,this._$Cv=i?.isConnected??!0}get parentNode(){let t=this._$AA.parentNode,e=this._$AM;return e!==void 0&&t?.nodeType===11&&(t=e.parentNode),t}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(t,e=this){t=K(this,t,e),ct(t)?t===w||t==null||t===""?(this._$AH!==w&&this._$AR(),this._$AH=w):t!==this._$AH&&t!==U&&this._(t):t._$litType$!==void 0?this.$(t):t.nodeType!==void 0?this.T(t):En(t)?this.k(t):this._(t)}O(t){return this._$AA.parentNode.insertBefore(t,this._$AB)}T(t){this._$AH!==t&&(this._$AR(),this._$AH=this.O(t))}_(t){this._$AH!==w&&ct(this._$AH)?this._$AA.nextSibling.data=t:this.T(B.createTextNode(t)),this._$AH=t}$(t){let{values:e,_$litType$:r}=t,i=typeof r=="number"?this._$AC(t):(r.el===void 0&&(r.el=dt.createElement($n(r.h,r.h[0]),this.options)),r);if(this._$AH?._$AD===i)this._$AH.p(e);else{let o=new Mt(i,this),s=o.u(this.options);o.p(e),this.T(s),this._$AH=o}}_$AC(t){let e=Mn.get(t.strings);return e===void 0&&Mn.set(t.strings,e=new dt(t)),e}k(t){me(this._$AH)||(this._$AH=[],this._$AR());let e=this._$AH,r,i=0;for(let o of t)i===e.length?e.push(r=new n(this.O(ut()),this.O(ut()),this,this.options)):r=e[i],r._$AI(o),i++;i<e.length&&(this._$AR(r&&r._$AB.nextSibling,i),e.length=i)}_$AR(t=this._$AA.nextSibling,e){for(this._$AP?.(!1,!0,e);t!==this._$AB;){let r=_n(t).nextSibling;_n(t).remove(),t=r}}setConnected(t){this._$AM===void 0&&(this._$Cv=t,this._$AP?.(t))}},j=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(t,e,r,i,o){this.type=1,this._$AH=w,this._$AN=void 0,this.element=t,this.name=e,this._$AM=i,this.options=o,r.length>2||r[0]!==""||r[1]!==""?(this._$AH=Array(r.length-1).fill(new String),this.strings=r):this._$AH=w}_$AI(t,e=this,r,i){let o=this.strings,s=!1;if(o===void 0)t=K(this,t,e,0),s=!ct(t)||t!==this._$AH&&t!==U,s&&(this._$AH=t);else{let a=t,l,u;for(t=o[0],l=0;l<o.length-1;l++)u=K(this,a[r+l],e,l),u===U&&(u=this._$AH[l]),s||=!ct(u)||u!==this._$AH[l],u===w?t=w:t!==w&&(t+=(u??"")+o[l+1]),this._$AH[l]=u}s&&!i&&this.j(t)}j(t){t===w?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,t??"")}},Et=class extends j{constructor(){super(...arguments),this.type=3}j(t){this.element[this.name]=t===w?void 0:t}},At=class extends j{constructor(){super(...arguments),this.type=4}j(t){this.element.toggleAttribute(this.name,!!t&&t!==w)}},Rt=class extends j{constructor(t,e,r,i,o){super(t,e,r,i,o),this.type=5}_$AI(t,e=this){if((t=K(this,t,e,0)??w)===U)return;let r=this._$AH,i=t===w&&r!==w||t.capture!==r.capture||t.once!==r.once||t.passive!==r.passive,o=t!==w&&(r===w||i);i&&this.element.removeEventListener(this.name,this,r),o&&this.element.addEventListener(this.name,this,t),this._$AH=t}handleEvent(t){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,t):this._$AH.handleEvent(t)}},$t=class{constructor(t,e,r){this.element=t,this.type=6,this._$AN=void 0,this._$AM=e,this.options=r}get _$AU(){return this._$AM._$AU}_$AI(t){K(this,t)}},Pn={M:de,P:I,A:pe,C:1,L:Tn,R:Mt,D:En,V:K,I:Z,H:j,N:At,U:Rt,B:Et,F:$t},$i=ce.litHtmlPolyfillSupport;$i?.(dt,Z),(ce.litHtmlVersions??=[]).push("3.3.3");var On=(n,t,e)=>{let r=e?.renderBefore??t,i=r._$litPart$;if(i===void 0){let o=e?.renderBefore??null;r._$litPart$=i=new Z(t.insertBefore(ut(),o),o,void 0,e??{})}return i._$AI(n),i};var ge=globalThis,F=class extends N{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let t=super.createRenderRoot();return this.renderOptions.renderBefore??=t.firstChild,t}update(t){let e=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(t),this._$Do=On(e,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return U}};F._$litElement$=!0,F.finalized=!0,ge.litElementHydrateSupport?.({LitElement:F});var Ti=ge.litElementPolyfillSupport;Ti?.({LitElement:F});(ge.litElementVersions??=[]).push("4.2.2");var{I:_a}=Pn;var Hn=n=>n.strings===void 0;var Cn={ATTRIBUTE:1,CHILD:2,PROPERTY:3,BOOLEAN_ATTRIBUTE:4,EVENT:5,ELEMENT:6},he=n=>(...t)=>({_$litDirective$:n,values:t}),Tt=class{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,r){this._$Ct=t,this._$AM=e,this._$Ci=r}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}};var pt=(n,t)=>{let e=n._$AN;if(e===void 0)return!1;for(let r of e)r._$AO?.(t,!1),pt(r,t);return!0},Pt=n=>{let t,e;do{if((t=n._$AM)===void 0)break;e=t._$AN,e.delete(n),n=t}while(e?.size===0)},Nn=n=>{for(let t;t=n._$AM;n=t){let e=t._$AN;if(e===void 0)t._$AN=e=new Set;else if(e.has(n))break;e.add(n),Hi(t)}};function Pi(n){this._$AN!==void 0?(Pt(this),this._$AM=n,Nn(this)):this._$AM=n}function Oi(n,t=!1,e=0){let r=this._$AH,i=this._$AN;if(i!==void 0&&i.size!==0)if(t)if(Array.isArray(r))for(let o=e;o<r.length;o++)pt(r[o],!1),Pt(r[o]);else r!=null&&(pt(r,!1),Pt(r));else pt(this,n)}var Hi=n=>{n.type==Cn.CHILD&&(n._$AP??=Oi,n._$AQ??=Pi)},Ot=class extends Tt{constructor(){super(...arguments),this._$AN=void 0}_$AT(t,e,r){super._$AT(t,e,r),Nn(this),this.isConnected=t._$AU}_$AO(t,e=!0){t!==this.isConnected&&(this.isConnected=t,t?this.reconnected?.():this.disconnected?.()),e&&(pt(this,t),Pt(this))}setValue(t){if(Hn(this._$Ct))this._$Ct._$AI(t,this);else{let e=[...this._$Ct._$AH];e[this._$Ci]=t,this._$Ct._$AI(e,this,0)}}disconnected(){}reconnected(){}};var Ci=800,be=class extends Ot{release=null;close=()=>{};name="";since=0;render(t,e){return w}update(t,[e,r]){return this.close=r,this.name=e,this.open(),w}open(){let t=globalThis.__fp3dNavOpen;this.release||!t||Date.now()-this.since<Ci||(this.release=t(()=>{this.release=null,this.since=Date.now(),this.close()},`pane:${this.name}`))}disconnected(){let t=this.release;this.release=null,t?.()}reconnected(){this.since=0,this.open()}},In=he(be);var Ni=Symbol.for("home-3d.custom-elements"),Ln=Symbol.for("home-3d.build"),Ii=["home-3d-panel","home-3d-card"],ye=typeof __FP3D_BUILD__=="string"?__FP3D_BUILD__:"dev",J;function _e(){let n=globalThis;return n[Ni]??={defined:new Map,watching:!1}}function Li(){if(J!==void 0)return J;if(ye==="dev")return J=!0;let n=globalThis,t=n[Ln];if(t!==void 0)return J=t===ye;let e=globalThis.customElements;return _e().defined.size>0||Ii.some(i=>e?.get(i)||Dn(i,void 0))?J=!1:(n[Ln]=ye,J=!0)}function Fn(){let n=globalThis.customElements;if(n){for(let[t,e]of _e().defined)if(e.registry!==n&&(e.registry=n,!n.get(t)))try{n.define(t,e.cls)}catch(r){console.warn(`Home 3D: could not define ${t} in the page's element registry`,r)}}}function Dn(n,t){if(typeof document>"u")return;let e;try{e=document.createElement(n)}catch{return}if(Object.getPrototypeOf(e)===HTMLElement.prototype||e instanceof HTMLUnknownElement||!(e instanceof HTMLElement))return;let i=e.constructor;return i===t?void 0:i}function zn(n,t){if(!Li())return!1;Fn();let e=globalThis.customElements;if(e.get(n))return!1;let r=_e(),i=Dn(n,t);if(i){try{e.define(n,i),r.defined.set(n,{cls:i,registry:e})}catch(o){console.warn(`Home 3D: could not define ${n} in the page's element registry`,o)}return!1}return e.define(n,t),r.defined.set(n,{cls:t,registry:e}),r.watching||(r.watching=!0,e.whenDefined("home-assistant").then(Fn)),!0}var ve="(max-width: 600px)";var Fi=480,Oa=`(max-width: ${Fi}px)`,Wn=1024,Di=500,Ha=`(min-width: 601px) and (max-width: ${Wn}px)`,Ca=`(min-width: ${Wn+1}px)`,Na=`(max-height: ${Di}px)`;function zi(n,t,e){let r=t-e*250;return n.reduce((i,o)=>Math.abs(o-r)<Math.abs(i-r)?o:i)}function Wi(n,t){let e=n.filter(o=>t-o.t<=100);if(e.length<2)return 0;let r=e[0],i=e[e.length-1];return i.t>r.t?(i.y-r.y)/(i.t-r.t):0}function Vi(n){return n.own||Math.abs(n.dx)>Math.abs(n.dy)?!1:n.head||n.dy>0&&!n.scrolled}var Vn="width: 40px; height: 5px; border-radius: 3px; background: var(--fp3d-muted, #94a3b8); opacity: 0.6;";var Bi=()=>typeof matchMedia=="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches,Ht=class{el=null;pull=null;timer;o;constructor(t){this.o=t}attach(t){let e=t??null;e!==this.el&&(this.listen("removeEventListener"),this.pull=null,clearTimeout(this.timer),this.el=e,this.listen("addEventListener"))}listen(t){let e=this.el;e&&(e[t]?.("touchstart",this.touch,{passive:!0}),e[t]?.("touchmove",this.touchMove,{passive:!1}),e[t]?.("touchend",this.letGo),e[t]?.("touchcancel",this.stop),e[t]?.("pointerdown",this.mouse))}begin(t,e,r){let i=this.el;if(this.pull=null,!i||this.o.on&&!this.o.on())return;clearTimeout(this.timer);let o=t.composedPath(),s=o.slice(0,o.indexOf(i)).filter(u=>u instanceof HTMLElement),a=s.findIndex(u=>u.hasAttribute("data-pull")),l=s.some(u=>u.matches('input[type="range"], [role="slider"]')||a<0&&getComputedStyle(u).touchAction==="none");this.pull={x:e,y:r,head:a>=0,own:l,path:s,height:i.getBoundingClientRect().height,moving:!1,trail:[{y:r,t:t.timeStamp}]}}follow(t,e,r){let i=this.pull;if(!i)return!1;if(!i.moving){let s=t-i.x,a=e-i.y;if(Math.hypot(s,a)<6)return!1;if(!Vi({head:i.head,own:i.own,dx:s,dy:a,scrolled:[...i.path,this.el].some(l=>l.scrollTop>0)}))return this.pull=null,!1;i.moving=!0,i.y=e,i.trail=[],this.o.start?.(i.height)}i.trail.push({y:e,t:r}),i.trail.length>12&&i.trail.shift();let o=e-i.y;return this.place(Math.max(0,o),0),this.o.grow?.(Math.max(0,-o)),!0}place(t,e){let r=this.el;if(!r)return;let i=r.style;i.transition=e?`translate ${e}ms ease-out, clip-path ${e}ms ease-out`:"none",i.translate=`0 ${t}px`,i.clipPath=`inset(-60px -60px ${t}px -60px)`;let o=this.o.veil?.();o&&(o.style.transition=e?`opacity ${e}ms ease-out`:"none",o.style.opacity=String(Math.max(0,1-t/(this.pull?.height||r.offsetHeight||1))))}clear(){for(let t of[this.el,this.o.veil?.()])if(t)for(let e of["transition","translate","clip-path","opacity"])t.style.removeProperty(e)}touch=t=>{if(t.touches.length>1)return this.stop();this.begin(t,t.touches[0].clientX,t.touches[0].clientY)};touchMove=t=>{!t.cancelable&&!this.pull?.moving&&(this.pull=null),this.follow(t.touches[0].clientX,t.touches[0].clientY,t.timeStamp)&&t.cancelable&&t.preventDefault()};mouse=t=>{if(t.pointerType==="touch"||t.button!==0)return;this.begin(t,t.clientX,t.clientY);let e=this.pull;if(!e?.head||e.path.some(o=>o.matches("button:not([data-pull]), a"))){this.pull=null;return}let r=o=>{this.follow(o.clientX,o.clientY,o.timeStamp)},i=o=>{removeEventListener("pointermove",r),removeEventListener("pointerup",i),removeEventListener("pointercancel",i),o.type==="pointerup"?this.letGo(o):this.stop()};addEventListener("pointermove",r),addEventListener("pointerup",i),addEventListener("pointercancel",i)};letGo=t=>{this.pull?.moving&&t.cancelable&&t.type==="touchend"&&t.preventDefault(),this.finish(t.timeStamp)};stop=()=>this.finish(null);finish(t){let e=this.pull;if(this.pull=null,!e?.moving||!this.el)return;let i=e.trail[e.trail.length-1].y-e.y,o=e.height-i,s=t===null?0:Wi(e.trail,t),a=t===null?e.height:zi([0,e.height,...this.o.rests?.()??[]],o,s);if(a<=0)return this.glide(e.height,this.o.close);this.clear(),!(this.o.rest?.(a,o,t!==null&&Math.abs(s)<.15)||i<=0)&&(this.place(i,0),this.el.offsetHeight,this.glide(0))}glide(t,e){let r=Bi()?0:200,i=()=>{e?.(),this.clear()};if(!r)return i();this.place(t,r),this.timer=setTimeout(i,r)}};var Ui=new Set(["ob","on_battery","onbattery","on battery","battery","outage","power_outage","power outage","offline","off_grid","no_grid"]),Ki=new Set(["power","plug","connectivity","running"]);function Bn(n){if(!n||n.state==="unavailable"||n.state==="unknown")return!1;let t=n.entity_id.split(".")[0];if(t==="binary_sensor")return Ki.has(String(n.attributes.device_class))?n.state==="off":n.state==="on";if(t==="input_boolean"||t==="switch")return n.state==="on";let e=Number(n.state);if(n.state!==""&&Number.isFinite(e))return n.attributes.unit_of_measurement==="V"&&e<100;let r=String(n.state).toLowerCase().trim();return Ui.has(r)||r.startsWith("ob ")}function G(n,t,e=9e5){let r=n.mean.length;if(!r||t<n.start)return NaN;let i=(t-n.start)/n.step-.5,o=Math.floor(i);if(o<0)return n.mean[0];if(o>=r-1){let c=Un(n,r-1);return c>=0&&t-(n.start+(c+.5)*n.step)<=e?n.mean[c]:NaN}let s=n.mean[o],a=n.mean[o+1],l=i-o;if(!Number.isNaN(s)&&!Number.isNaN(a))return s+(a-s)*l;let u=Un(n,o);return u>=0&&t-(n.start+(u+.5)*n.step)<=e?n.mean[u]:NaN}function Un(n,t){for(let e=t;e>=0;e--)if(!Number.isNaN(n.mean[e]))return e;return-1}function Kn(n,t,e=0){if(typeof t=="number"&&t>=0&&t<=6)return 10**-t;switch(typeof n=="string"?n:""){case"\xB0C":case"\xB0F":case"K":case"A":case"bar":case"km/h":case"m/s":return .1;case"%":case"V":case"hPa":case"mbar":case"dB":case"dBm":return 1;case"W":case"VA":case"var":case"ppm":case"lx":case"\xB5g/m\xB3":return Math.abs(e)>=1e3?10:1;case"kW":case"kWh":case"kVA":return .01;default:return Math.abs(e)>=100?1:Math.abs(e)>=10?.1:.01}}function jn(n,t){if(!Number.isFinite(n))return"unknown";let e=t>=1?0:Math.min(6,Math.max(0,Math.round(-Math.log10(t)))),i=(Math.round(n/t)*t).toFixed(e);return/^-0(\.0*)?$/.test(i)?i.slice(1):i}var ji=n=>typeof n=="string"?{s:n,a:null}:{s:String(n[0]),a:n[1]&&typeof n[1]=="object"?n[1]:null},D=n=>`${n.s}\0${n.a?JSON.stringify(n.a):""}`;function qn(n){let t=[...n].sort((d,g)=>d.day_start-g.day_start),e=new Map,r=new Map,i=new Set,o=1/0,s=-1/0,a=null,l=!1,u=null;for(let d of t){o=Math.min(o,d.day_start*1e3),s=Math.max(s,d.end*1e3),d.oldest===null?l=!0:a=a===null?d.oldest*1e3:Math.min(a,d.oldest*1e3),u??=d.keep_days;for(let[g,f]of Object.entries(d.entities??{})){let m=e.get(g)??[],y=d.day_start*1e3,_=Math.min(f.t.length,f.v.length);for(let k=0;k<_;k++){let h=f.tab[f.v[k]];if(h===void 0)continue;let b=ji(h),M=D(b),E=m[m.length-1],T=y+f.t[k]*1e3;E&&(T<E.t||E.k===M)||m.push({t:T,v:b,k:M})}e.set(g,m)}for(let[g,f]of Object.entries(d.stats??{})){let m=r.get(g)??[];m.push({start:f.start*1e3,step:f.step*1e3,mean:f.mean}),r.set(g,m)}for(let g of d.missing??[])i.add(g)}let c=new Map;for(let[d,g]of e){if(!g.length)continue;let f=[],m=new Map,y=new Float64Array(g.length),_=new Uint32Array(g.length),k=new Float64Array(g.length);for(let h=0;h<g.length;h++){let b=m.get(g[h].k);b===void 0&&(b=f.length,f.push(g[h].v),m.set(g[h].k,b)),y[h]=g[h].t,_[h]=b,k[h]=h>0&&g[h-1].v.s===g[h].v.s?k[h-1]:g[h].t}c.set(d,{id:d,times:y,vals:_,values:f,since:k}),i.delete(d)}let p=new Map;for(let[d,g]of r){let f=g[0].step;if(!(f>0))continue;let m=Math.min(...g.map(h=>h.start)),y=Math.max(...g.map(h=>h.start+h.mean.length*h.step)),_=Math.max(0,Math.round((y-m)/f));if(!_)continue;let k=new Float32Array(_).fill(NaN);for(let h of g)h.mean.forEach((b,M)=>{let E=Math.round((h.start+M*h.step-m)/f);typeof b=="number"&&Number.isFinite(b)&&E>=0&&E<_&&(k[E]=b)});k.every(h=>Number.isNaN(h))||(p.set(d,{id:d,start:m,step:f,mean:k}),i.delete(d))}return{start:Number.isFinite(o)?o:0,end:Number.isFinite(s)?s:0,oldest:l?null:a,keepDays:u,tracks:c,series:p,missing:i}}function R(n,t){let e=0,r=n.length-1;if(r<0||n[0]>t)return-1;for(;e<r;){let i=e+r+1>>1;n[i]<=t?e=i:r=i-1}return e}var Q=class{tracks;idx;t=-1/0;constructor(t){this.tracks=[...t.tracks.values()],this.idx=new Int32Array(this.tracks.length).fill(-1)}at(t){let e=t>=this.t;for(let r=0;r<this.tracks.length;r++){let i=this.tracks[r].times,o=this.idx[r];if(!e)o=R(i,t);else{let s=0;for(;o+1<i.length&&i[o+1]<=t&&s<8;)o++,s++;o+1<i.length&&i[o+1]<=t&&(o=R(i,t))}this.idx[r]=o}return this.t=t,this.idx}value(t){let e=this.idx[t];return e<0?null:this.tracks[t].values[this.tracks[t].vals[e]]}},Gi=new Set(["unavailable","unknown"]);function we(n,t=5*6e4,e=.6,r=10*6e4,i=-1/0){let o=new Q(n);if(!o.tracks.length)return[];let s=Math.max(n.oldest??n.start,i),a=[],l=null;for(let u=s;u<=n.end;u+=t){o.at(u);let c=0;for(let d=0;d<o.tracks.length;d++){let g=o.value(d);(!g||Gi.has(g.s))&&c++}let p=c/o.tracks.length>=e;p&&l===null&&(l=u),!p&&l!==null&&(u-l>=r&&a.push([l,u]),l=null)}return l!==null&&n.end-l>=r&&a.push([l,n.end]),a}function Yn(n){for(let t=0;t<n.times.length;t++)n.since[t]=t>0&&n.values[n.vals[t-1]].s===n.values[n.vals[t]].s?n.since[t-1]:n.times[t]}function qi(n,t){let e=[...n.values],r=new Map(e.map((u,c)=>[D(u),c])),i=t.values.map(u=>{let c=D(u),p=r.get(c);return p===void 0&&(p=e.length,e.push(u),r.set(c,p)),p}),o=t.times.length?t.times[0]:1/0,s=[],a=[];for(let u=0;u<n.times.length&&n.times[u]<o;u++)s.push(n.times[u]),a.push(n.vals[u]);for(let u=0;u<t.times.length;u++){let c=i[t.vals[u]];a.length&&a[a.length-1]===c||(s.push(t.times[u]),a.push(c))}let l={id:n.id,times:Float64Array.from(s),vals:Uint32Array.from(a),values:e,since:new Float64Array(s.length)};return(n.dropped||t.dropped)&&(l.dropped=Float64Array.from([...n.dropped??[],...t.dropped??[]]).sort()),Yn(l),l}function Yi(n,t){let e=n.step,r=Math.min(n.start,t.start),i=Math.max(n.start+n.mean.length*n.step,t.start+t.mean.length*t.step),o=Math.max(0,Math.round((i-r)/e)),s=new Float32Array(o).fill(NaN);for(let a of[n,t])for(let l=0;l<a.mean.length;l++){let u=Math.round((a.start+l*a.step-r)/e);!Number.isNaN(a.mean[l])&&u>=0&&u<o&&(s[u]=a.mean[l])}return{id:n.id,start:r,step:e,mean:s}}function Xn(n,t){let[e,r]=n.start<=t.start?[n,t]:[t,n],i=new Map;for(let l of new Set([...e.tracks.keys(),...r.tracks.keys()])){let u=e.tracks.get(l),c=r.tracks.get(l);i.set(l,u&&c?qi(u,c):u??c)}let o=new Map;for(let l of new Set([...e.series.keys(),...r.series.keys()])){let u=e.series.get(l),c=r.series.get(l);o.set(l,u&&c?Yi(u,c):u??c)}let s=new Set([...e.missing,...r.missing].filter(l=>!i.has(l)&&!o.has(l))),a=e.oldest===null?null:e.oldest<e.end?e.oldest:r.oldest??r.start;return{start:e.start,end:Math.max(e.end,r.end),oldest:a,keepDays:r.keepDays??e.keepDays,tracks:i,series:o,missing:s}}function Zn(n){let t=0;for(let e of n.tracks.values())t+=e.times.length;return t}function Jn(n){let t=0;for(let e of n.tracks.values())t+=e.times.length*20+e.values.length*120;for(let e of n.series.values())t+=e.mean.length*4;return t}var Qn=3e5;function tr(n,t,e=6e4,r=5*6e4){let i=0;for(let o of t){let s=n.tracks.get(o);if(!s||s.times.length<3)continue;let a=s.times.length,l=f=>s.values[s.vals[f]].s,u=[],c=[],p=null;for(let f=0;f<a;f++){let m=u.length?u[u.length-1]:-1;if(m>=0&&p!==null&&l(m)==="off"&&l(f)==="on"&&f+1<a&&l(f+1)==="off"&&s.times[f+1]-s.times[f]<e&&s.times[f]-p<=r){c.push(s.times[f]),f++,i+=2;continue}if(m>=0&&s.vals[m]===s.vals[f]){i++;continue}m>=0&&l(m)==="on"&&l(f)!=="on"&&(p=s.times[f]),u.push(f)}if(u.length===a)continue;let d=Float64Array.from(u,f=>s.times[f]),g=Uint32Array.from(u,f=>s.vals[f]);s.times=d,s.vals=g,s.since=new Float64Array(u.length),c.length&&(s.dropped=Float64Array.from([...s.dropped??[],...c]).sort()),Yn(s)}return i}var Gn=new WeakMap;function Xi(n){let t=Gn.get(n);return(!t||t.size!==n.values.length)&&(t=new Map(n.values.map((e,r)=>[D(e),r])),Gn.set(n,t)),t}function xe(n,t){let e=Xi(n),r=n.times.length,i=r?n.times[r-1]:-1/0,o=r?n.vals[r-1]:-1,s=[],a=[];for(let d of t){if(d.t<i)continue;let g=D(d.v),f=e.get(g);f!==o&&(f===void 0&&(f=n.values.length,n.values.push(d.v),e.set(g,f)),s.push(d.t),a.push(f),i=d.t,o=f)}if(!s.length)return 0;let l=r+s.length,u=new Float64Array(l);u.set(n.times),u.set(s,r);let c=new Uint32Array(l);c.set(n.vals),c.set(a,r);let p=new Float64Array(l);p.set(n.since);for(let d=r;d<l;d++)p[d]=d>0&&n.values[c[d-1]].s===n.values[c[d]].s?p[d-1]:u[d];return n.times=u,n.vals=c,n.since=p,s.length}function er(n,t){let e=-1;for(let i of t)Number.isFinite(i.value)&&i.t>=n.start&&(e=Math.max(e,Math.floor((i.t-n.start)/n.step)));if(e<0)return 0;if(e>=n.mean.length){let i=new Float32Array(e+1).fill(NaN);i.set(n.mean),n.mean=i}let r=0;for(let i of t){if(!Number.isFinite(i.value)||i.t<n.start)continue;let o=Math.floor((i.t-n.start)/n.step);Number.isNaN(n.mean[o])&&(n.mean[o]=i.value,r++)}return r}function nr(n,t){let e={id:n,times:new Float64Array(0),vals:new Uint32Array(0),values:[],since:new Float64Array(0)};return xe(e,t)?e:null}function rr(n,t){if(t<=n.start)return n;let e=new Map;for(let[o,s]of n.tracks){let a=Math.max(0,R(s.times,t));if(a===0){e.set(o,s);continue}let l={id:o,times:s.times.slice(a),vals:s.vals.slice(a),values:s.values,since:s.since.slice(a)};s.dropped&&(l.dropped=s.dropped.filter(u=>u>=t)),e.set(o,l)}let r=new Map;for(let[o,s]of n.series){let a=Math.max(0,Math.floor((t-s.start)/s.step));r.set(o,a?{id:o,start:s.start+a*s.step,step:s.step,mean:s.mean.slice(a)}:s)}let i=n.oldest!==null&&n.oldest>t?n.oldest:null;return{...n,start:t,oldest:i,tracks:e,series:r}}function ir(n,t,e,r){let i={};for(let s of t){let a=n.series.get(s),l=n.tracks.get(s);if(!a&&!l)continue;let u=[];for(let c=Math.floor(e/3e5)*3e5;c<r;c+=3e5){let p=NaN;if(a){let d=Math.floor((c+15e4-a.start)/a.step);p=d>=0&&d<a.mean.length?a.mean[d]:NaN}else if(l){let d=R(l.times,c+15e4);p=d<0?NaN:Number(l.values[l.vals[d]].s)}Number.isFinite(p)&&u.push({start:c,mean:p})}u.length&&(i[s]=u)}return i}var q=null;function ke(n){let t=n?.locale?.time_zone,e=n?.config?.time_zone;if(t!=="server"||!e)return null;try{return new Intl.DateTimeFormat("en-US",{timeZone:e}),e}catch{return null}}function Se(n){q=n}var or=new Map;function Zi(n){let t=or.get(n);return t||(t=new Intl.DateTimeFormat("en-US",{timeZone:n,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric"}),or.set(n,t)),t}function Nt(n,t){let e=[0,0,0,0,0,0];for(let r of Zi(t).formatToParts(n)){let i=Number(r.value);r.type==="year"?e[0]=i:r.type==="month"?e[1]=i-1:r.type==="day"?e[2]=i:r.type==="hour"?e[3]=i%24:r.type==="minute"?e[4]=i:r.type==="second"&&(e[5]=i)}return e}function Ct(n,t){let[e,r,i,o,s,a]=Nt(n,t),l=n-(n%1e3+1e3)%1e3;return Date.UTC(e,r,i,o,s,a)-l}function tt(n,t=q){return t?Nt(n,t)[3]:new Date(n).getHours()}function L(n,t=q){if(!t)return new Date(n).setHours(0,0,0,0);let[e,r,i]=Nt(n,t),o=Date.UTC(e,r,i)-Ct(n,t);return o=Date.UTC(e,r,i)-Ct(o,t),o}function It(n,t=q){return L(L(n,t)+27*36e5,t)}function Lt(n,t=q){if(!t)return new Date(n).setMinutes(0,0,0);let[,,,,e,r]=Nt(n,t);return n-(n%1e3+1e3)%1e3-(e*60+r)*1e3}function Me(n,t,e,r=q){if(!r){let s=new Date(n);return s.setHours(t,e,0,0),s.getTime()}let i=L(n,r),o=i+(t*60+e)*6e4;return o-(Ct(o,r)-Ct(i,r))}function mt(n=q){return n?{timeZone:n}:{}}var Ft={alarm:100,smoke:95,gas:95,co:95,water:90,outage:88,rain:70,door:50,lock:45,garage:40,camera:38,motion:35,washer:25,robot_done:20,robot_start:15,window:12,battery_full:10,pv_peak:8},ar=new Set(["window","battery_full","pv_peak"]),Dt=new Set(["alarm","smoke","gas","co","water","outage"]),Ee={alarm:"safety",smoke:"safety",gas:"safety",co:"safety",water:"safety",outage:"safety",motion:"safety",camera:"safety",door:"openings",lock:"openings",garage:"openings",rain:"openings",window:"openings",washer:"devices",robot_start:"devices",robot_done:"devices",battery_full:"energy",pv_peak:"energy"},Ji=new Set(["rainy","pouring","lightning-rainy","hail","snowy-rainy"]),ft=new Set(["unavailable","unknown"]),Y=new Set(["on","open","opening","tilted"]);function Qi(n){let t=tt(n);return t>=23||t<5}function*gt(n){let t=null;for(let e=0;e<n.times.length;e++){let r=n.values[n.vals[e]].s;r!==t&&(yield{t:n.times[e],from:t,to:r}),t=r}}function et(n,t,e){let r=[],i=null;for(let o of gt(n)){let s=t.has(o.to);s&&i===null&&(i=o.t),!s&&i!==null&&(r.push([i,o.t]),i=null)}return i!==null&&r.push([i,e]),r}function to(n,t){let e=n.tracks.get(t);if(e){let o=[];for(let s=0;s<e.times.length;s++){let a=Number(e.values[e.vals[s]].s);Number.isFinite(a)&&o.push({t:e.times[s],w:a})}return o}let r=n.series.get(t);if(!r)return[];let i=[];for(let o=0;o<r.mean.length;o++){let s=r.start+(o+.5)*r.step,a=G(r,s);Number.isFinite(a)&&i.push({t:s,w:a})}return i}function eo(n,t=10,e=5,r=20*6e4){let i=[],o=null;for(let s of n)o===null&&s.w>t?o=s.t:o!==null&&s.w<e&&(s.t-o>=r&&i.push(s.t),o=null);return i}function sr(n,t,e,r,i=3e5){let o=Math.max(0,Math.ceil((r-e)/i)),s=new Float64Array(o).fill(NaN),a=n.series.get(t),l=n.tracks.get(t);for(let u=0;u<o;u++){let c=e+(u+.5)*i;if(a)s[u]=G(a,c);else if(l){let p=R(l.times,c);s[u]=p<0?NaN:Number(l.values[l.vals[p]].s)}}return s}function no(n,t){let e=[],i=Math.floor(n.start/3e5)*3e5;for(let o of t.soc){let s=sr(n,o,i,n.end),a=!1;s.forEach((l,u)=>{Number.isNaN(l)||(l<95?a=!0:l>=99&&a&&(a=!1,e.push({t:i+(u+.5)*3e5,kind:"battery_full",entity:o})))})}if(t.solar.length){let o=t.solar.map(c=>sr(n,c,i,n.end)),s=o[0].length,a=-1,l={t:0,w:0},u=()=>{l.w>100&&e.push({t:l.t,kind:"pv_peak",entity:t.solar[0]}),l={t:0,w:0}};for(let c=0;c<s;c++){let p=i+(c+.5)*3e5,d=L(p);d!==a&&(a>=0&&u(),a=d);let g=0;for(let f of o)Number.isNaN(f[c])||(g+=Math.max(0,f[c]));g>l.w&&(l={t:p,w:g})}a>=0&&(n.end>=It(a)||t.sunDown?.(n.end))&&u()}return e}function lr({timeline:n,roles:t,weather:e,night:r=Qi,energy:i=null,outage:o=null}){let s=[],a=(d,g,f)=>{d>=n.start&&d<=n.end&&s.push({t:d,kind:g,entity:f})},l=e?n.tracks.get(e):void 0,u=l?et(l,Ji,n.end):[];for(let[d,g]of t){if(g==="washer"){for(let m of eo(to(n,d)))a(m,"washer",d);continue}let f=n.tracks.get(d);if(f){if(g==="window"||g==="window_more"){for(let[m,y]of et(f,Y,n.end)){g==="window"&&m>n.start&&m>f.times[0]&&a(m,"window",d);for(let[_,k]of u)m<k&&_<y&&a(Math.max(m,_),"rain",d)}continue}for(let m of gt(f))if(m.from!==null)switch(g){case"door":Y.has(m.to)&&!Y.has(m.from)&&!ft.has(m.from)&&a(m.t,"door",d);break;case"garage":(m.to==="on"||m.to==="open"||m.to==="opening")&&(m.from==="off"||m.from==="closed"||m.from==="closing")&&a(m.t,"garage",d);break;case"lock":(m.to==="unlocked"||m.to==="open")&&(m.from==="locked"||m.from==="locking")&&a(m.t,"lock",d);break;case"alarm":m.to==="triggered"&&a(m.t,"alarm",d);break;case"smoke":case"gas":case"co":case"water":m.to==="on"&&m.from!=="on"&&!ft.has(m.from)&&a(m.t,g,d);break;case"motion":m.to==="on"&&m.from==="off"&&r(m.t)&&a(m.t,"motion",d);break;case"camera":m.to==="on"&&m.from!=="on"&&!ft.has(m.from)&&a(m.t,"camera",d);break;case"robot":m.to==="cleaning"&&m.from!=="cleaning"&&m.from!=="paused"?a(m.t,"robot_start",d):m.to==="docked"&&(m.from==="cleaning"||m.from==="returning"||m.from==="paused")&&a(m.t,"robot_done",d);break}}}if(i)for(let d of no(n,i))a(d.t,d.kind,d.entity);let c=o?n.tracks.get(o.id):void 0;if(o&&c){let d=g=>Bn({entity_id:o.id,state:g,attributes:o.attributes});for(let g of gt(c))g.from!==null&&d(g.to)&&!d(g.from)&&a(g.t,"outage",o.id)}s.sort((d,g)=>d.t-g.t||Ft[g.kind]-Ft[d.kind]);let p=new Map;return s.filter(d=>{let g=`${d.kind}:${d.entity}`,f=p.get(g),m=d.kind==="motion"?30*6e4:5*6e4;return f!==void 0&&d.t-f<m?!1:(p.set(g,d.t),!0)})}function ur(n,t){let e=[];for(let r=n.length-1;r>=0;r--){let i=n[r];if(!t.has(Ee[i.kind]))continue;let o=Lt(i.t),s=e[e.length-1];s&&s.hour===o?s.events.unshift(i):e.push({hour:o,events:[i]})}return e}function cr(n,t,e=14){let r=[];for(let i of n){let o=t(i.t),s=r[r.length-1];s&&o-s.x<e?(s.events.push(i),Ft[i.kind]>Ft[s.top.kind]&&(s.top=i,s.t=i.t)):r.push({x:o,t:i.t,top:i,events:[i]})}return r}var ro="home3d.time_format",zt={};function io(n){zt.pref=n==="12"||n==="24"?n:"auto"}function Wt(n,t=n?.language){let e=t?.replace("_","-"),r=n?.config?.country;if(!e||!r)return e||void 0;try{return new Intl.Locale(e).region?e:new Intl.Locale(e,{region:r}).toString()}catch{return e}}function oo(){if(zt.pref===void 0)try{io(localStorage.getItem(ro))}catch{zt.pref="auto"}return zt.pref??"auto"}function dr(n,t){let e=oo();if(e!=="auto")return e==="12";let r=n?.time_format;if(r==="12"||r==="am_pm")return!0;if(r==="24"||r==="twenty_four")return!1;try{let i=r==="system"?void 0:(n?.language||t||void 0)?.replace("_","-");return new Intl.DateTimeFormat(i,{hour:"numeric"}).resolvedOptions().hourCycle?.startsWith("h12")??!1}catch{return!1}}function Vt(n){return{h12:dr(n?.locale,n?.language),language:Wt(n)}}function so(n){return n?{hour12:!0}:{hourCycle:"h23"}}var pr=new Map;function ao(n,t,e){let r=n?.replace("_","-"),i=`${r}|${e}|${JSON.stringify(t)}`,o=pr.get(i);if(!o){try{o=new Intl.DateTimeFormat(r,e?{...t,timeZone:e}:t)}catch{o=new Intl.DateTimeFormat(void 0,t)}pr.set(i,o)}return o}function Ae(n,t,e={}){if(!Number.isFinite(+n))return"\u2013";let r={hour:t.h12?"numeric":"2-digit",minute:"2-digit",...e.seconds?{second:"2-digit"}:{},...so(t.h12)};return ao(t.language,r,e.timeZone).format(n)}var Ut=[60,360,900,3600],Re=[60,360,900,3600,14400],mr=360;function fr(n,t){return n==="low"||t?500:n==="high"?167:250}var Bt=class{start;end;t;playing=!1;speed;speeds;constructor(t,e,r,i=mr,o=Ut){this.start=t,this.end=e,this.speeds=o,this.t=Math.min(e,Math.max(t,r)),this.speed=o.includes(i)?i:mr}setRange(t,e,r=this.speeds){this.start=t,this.end=e,this.speeds=r,r.includes(this.speed)||(this.speed=r.includes(3600)?3600:r[r.length-1]),this.t=Math.min(e,Math.max(t,this.t))}play(){this.t>=this.end&&(this.t=this.start),this.playing=!0}pause(){this.playing=!1}toggle(){this.playing?this.pause():this.play()}seek(t){this.t=Math.min(this.end,Math.max(this.start,t))}advance(t){if(!this.playing||!(t>0))return!1;let e=Math.min(this.end,this.t+t*this.speed),r=e!==this.t;return this.t=e,this.t>=this.end&&(this.playing=!1),r}nextSpeed(){let t=this.speeds.indexOf(this.speed);return this.speed=this.speeds[(t+1)%this.speeds.length],this.speed}};function gr(n,t,e,r=3e4){if(e>0)return n.find(i=>i.t>t+r)??null;for(let i=n.length-1;i>=0;i--)if(n[i].t<t-r)return n[i];return null}function hr(n,t,e){let r=0,i=n.length;for(;r<i;){let s=r+i>>1;n[s].t<t?r=s+1:i=s}let o=r;for(;o<n.length&&n[o].t<=e;)o++;return r===0&&o===n.length?n:n.slice(r,o)}function $e(n,t,e,r){if(!(e>t))return null;let i=0,o=n.length;for(;i<o;){let s=i+o>>1;n[s].t<=t?i=s+1:o=s}for(let s=i;s<n.length&&n[s].t<=e;s++)if(r(n[s]))return n[s];return null}function Kt(n,t){let e=(n??"").trim(),r=/^-(\d+(?:[.,]\d+)?)\s*(h|m|min)$/i.exec(e);if(r)return t-Number(r[1].replace(",","."))*(r[2].toLowerCase()==="h"?36e5:6e4);let i=/^(\d{1,2}):(\d{2})$/.exec(e);if(!i||Number(i[1])>23||Number(i[2])>59)return null;let o=Me(t,Number(i[1]),Number(i[2]));return o>t?Me(o-864e5,Number(i[1]),Number(i[2])):o}var br=st`
  b,
  h2,
  h3,
  small,
  span {
    unicode-bidi: plaintext;
    text-align: -webkit-match-parent;
    text-align: match-parent;
  }
  button {
    unicode-bidi: plaintext;
  }
`;var ht={prev:"M6 6h2v12H6zM20 6v12l-10-6z",play:"M8 5v14l11-7z",pause:"M7 5h4v14H7zM13 5h4v14h-4z",next:"M16 6h2v12h-2zM4 6v12l10-6z",list:"M4 6h16v2H4zM4 11h16v2H4zM4 16h16v2H4z"},jt=n=>Rn`<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d=${n} /></svg>`,lo=60,uo=(n,t)=>n-t>=lo,yr={alarm:"#ff3b4f",smoke:"#ff3b4f",outage:"#ffc83a",gas:"#ff3b4f",co:"#ff3b4f",water:"#3aa0ff",rain:"#6cc8ff",door:"#ffb020",lock:"#ffb020",garage:"#ffb020",window:"#ffd27a",motion:"#b48cff",camera:"#e07aff",washer:"#4dff9a",robot_start:"#4dff9a",robot_done:"#4dff9a",battery_full:"#ffe27a",pv_peak:"#ffe27a"},co={alarm:"#ff3b4f",door:"#ffb020",window:"#ffd27a",window_open:"#6cc8ff",light_on:"#ffe27a",motion:"#b48cff",appliance:"#4dff9a"},po=6,Te=class extends F{static properties={session:{attribute:!1},demo:{type:Boolean},_w:{state:!0},_label:{state:!0},_toast:{state:!0},_sheet:{state:!0},_filters:{state:!0},_awayFrom:{state:!0},_compare:{state:!0}};unlisten=null;listened=null;resize=null;sig="";dragT=null;pressX=null;scrubAt=0;scrubTimer;holdTimer;held=!1;labelTimer;toastTimer;clusters=[];clusterSig="";awayOffer=null;awayCache=null;constructor(){super(),this.session=null,this.demo=!1,this._w=0,this._label=null,this._toast=!1,this._sheet=null,this._filters=new Set(["safety","openings","devices","energy"]),this._awayFrom=null,this._compare=!1}onBlocked=()=>{this._toast=!0,clearTimeout(this.toastTimer),this.toastTimer=setTimeout(()=>this._toast=!1,2600)};onKey=t=>{let e=this.session,r=t.composedPath()[0];if(!(!e?.playback||t.ctrlKey||t.metaKey||t.altKey||r&&/^(INPUT|TEXTAREA|SELECT)$/.test(r.tagName)||r?.isContentEditable))if(t.key===" "){if(r?.tagName==="BUTTON")return;t.preventDefault(),e.toggle()}else(t.key==="ArrowLeft"||t.key==="ArrowRight")&&(t.preventDefault(),e.seek(e.playback.t+(t.key==="ArrowLeft"?-1:1)*(t.shiftKey?36e5:3e5)))};onEscape=t=>{t.key!=="Escape"||!this._sheet||(t.stopImmediatePropagation(),this._sheet=null)};connectedCallback(){super.connectedCallback(),window.addEventListener("fp3d-replay-blocked",this.onBlocked),window.addEventListener("keydown",this.onKey),window.addEventListener("keydown",this.onEscape,!0)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("fp3d-replay-blocked",this.onBlocked),window.removeEventListener("keydown",this.onKey),window.removeEventListener("keydown",this.onEscape,!0),this.unlisten?.(),this.unlisten=null,this.listened=null,this.resize?.disconnect(),this.resize=null;for(let t of[this.scrubTimer,this.holdTimer,this.labelTimer,this.toastTimer])clearTimeout(t)}puller=new Ht({on:()=>matchMedia(ve).matches,close:()=>this._sheet=null});updated(){this.puller.attach(this.renderRoot.querySelector(".sheet")),this.session!==this.listened&&(this.unlisten?.(),this.listened=this.session,this.unlisten=this.session?this.session.listen(()=>this.onTick()):null);let t=this.renderRoot.querySelector(".track");t&&!this.resize&&typeof ResizeObserver=="function"&&(this.resize=new ResizeObserver(e=>{let r=Math.round(e[0]?.contentRect.width??0);r!==this._w&&(this._w=r)}),this.resize.observe(t)),this.onTick()}signature(){let t=this.session,e=t?.playback,r=this._sheet==="day"&&e?L(e.t):0;return`${t?.state}|${t?.error}|${Math.round((t?.progress??0)*20)}|${e?.playing}|${e?.speed}|${t?.events.length}|${t?.allEvents.length}|${t?.range}|${t?.maxDays}|${t?.loadingDay}|${t?.full}|${t?.version}|${t?.atNow}|${t?.follow}|${t?.stopImportant}|${r}`}onTick(){let t=this.signature();t!==this.sig&&(this.sig=t,this.requestUpdate());let e=this.session,r=e?.playback;!e||!r||this.showTime(this.dragT??r.t)}showTime(t){let e=this.renderRoot.querySelector(".clock-time"),r=this.renderRoot.querySelector(".clock-ago");e&&(e.textContent=this.clockText(t)),r&&(r.textContent=this.agoText(t)),this.placeHead(this.xOf(t))}placeHead(t){let e=this.renderRoot.querySelector(".head");e&&(e.style.transform=`translateX(${t.toFixed(1)}px)`)}get language(){return this.session?.opts.live.language??navigator.language}xOf(t){let e=this.session;return!e||!this._w?0:(t-e.start)/(e.end-e.start)*this._w}tOf(t){let e=this.session;return e.start+Math.min(this._w,Math.max(0,t))/Math.max(1,this._w)*(e.end-e.start)}weekday(t){return new Date(t).toLocaleDateString(this.language,{weekday:"short",...mt()}).replace(/\.$/,"")}clockText(t){return`${this.weekday(t)} ${this.time(t)}`}agoText(t){let e=this.session,r=Math.round((e.end-t)/6e4);return r<1?e.t("tt_now"):e.t("tt_ago",{d:this.duration(r*6e4)})}duration(t){let e=this.session,r=Math.round(t/6e4),i=Math.floor(r/1440),o=Math.floor(r%1440/60),s=r%60;return i?`${e.t("tt_days",{n:i})}${o?` ${o} h`:""}`:o?`${o} h${s?` ${s} min`:""}`:`${s} min`}name(t){let e=this.session;return e.names.get(t)??e.opts.name?.(t)??e.opts.live.states[t]?.attributes.friendly_name??t}eventText(t){return this.session.t(`tt_ev_${t.kind}`,{name:this.name(t.entity)})}time(t){return Ae(t,Vt(this.session?.opts.live),mt())}onDown(t){this.session?.playback&&(t.target.closest(".mark")?this.pressX=t.clientX:this.startDrag(t))}startDrag(t){t.currentTarget.setPointerCapture?.(t.pointerId),this._label=null,this.session.pause(),this.scrub(t,!0)}onMove(t){this.dragT!==null?this.scrub(t,!1):t.buttons===0?this.pressX=null:this.pressX!==null&&Math.abs(t.clientX-this.pressX)>=po&&(this.pressX=null,clearTimeout(this.holdTimer),this.held=!0,this.startDrag(t))}onUp(t){this.pressX=null,this.dragT!==null&&(this.scrub(t,!0),this.dragT=null,setTimeout(()=>this.held=!1))}scrub(t,e){let r=this.session,i=this.renderRoot.querySelector(".track"),o=t.clientX-i.getBoundingClientRect().left,s=Math.max(r.playback?.start??r.start,this.tOf(o));this.dragT=s,this.showTime(s),clearTimeout(this.scrubTimer);let a=r.opts.spec.low||r.opts.quality==="low"?160:70,l=performance.now();e||l-this.scrubAt>=a?(this.scrubAt=l,r.seek(s)):this.scrubTimer=setTimeout(()=>{this.scrubAt=performance.now(),r.seek(s)},a)}markDown(t){this.held=!1,clearTimeout(this.holdTimer),this.holdTimer=setTimeout(()=>{this.held=!0,this.showLabel(t)},450)}markUp(){clearTimeout(this.holdTimer)}markClick(t){if(this.held){this.held=!1;return}this.session?.seek(t.t,!0),this.showLabel(t,2500)}showLabel(t,e=4500){this._label={x:t.x,lines:t.events.slice(0,4).map(r=>`${this.time(r.t)} \xB7 ${this.eventText(r)}`).concat(t.events.length>4?[`+${t.events.length-4}`]:[])},clearTimeout(this.labelTimer),this.labelTimer=setTimeout(()=>this._label=null,e)}renderTrack(){let t=this.session,e=this._w;if(!e)return w;let r=t.range==="7d",i=m=>`${((m-t.start)/(t.end-t.start)*100).toFixed(3)}%`,o=(m,y,_,k)=>y>m?x`<i class=${_} style="left:${i(Math.max(m,t.start))};width:calc(${i(Math.min(y,t.end))} - ${i(Math.max(m,t.start))})">${k?x`<span>${k}</span>`:w}</i>`:w,s=t.timeline?.oldest??null,a=t.playback?.start??t.start,l=t.recorderStart,u=w;a>t.start+6e4&&(t.loadingDay!==null?u=o(t.start,a,"loading",t.t("tt_loading_day",{day:this.weekday(t.loadingDay+12*36e5)})):l!==null&&l>t.start?u=o(t.start,a,"nodata",t.t("tt_recorder_days",{n:t.timeline?.keepDays??0})):u=o(t.start,a,"nodata",t.full?t.t("tt_memory_full"):""));let c=r?e/(t.end-t.start)*36e5*3>=12?3:6:1,p=e>=640?3:6,d=[],g=Lt(t.start);for(g<t.start&&(g+=36e5);g<=t.end;g+=36e5){let m=tt(g);if(m%c)continue;let y=m===0,_=y?r?`${this.weekday(g)} ${new Date(g).toLocaleDateString(this.language,{day:"numeric",...mt()}).replace(/\.$/,"")}.`:this.weekday(g):!r&&m%p===0?this.time(g):"",k=_&&uo(e,this.xOf(g))?_:"";d.push(x`<b class="tick ${y?"tick-day":_?"tick-major":""}" style="left:${i(g)}">${k?x`<span>${k}</span>`:w}</b>`)}let f=`${e}|${t.events.length}|${t.start}|${t.end}|${t.version}|${a}`;return f!==this.clusterSig&&(this.clusterSig=f,this.clusters=cr(t.shownEvents(),m=>this.xOf(m),e<500?18:14)),x`${t.nights.map(([m,y])=>o(m,y,"night"))} ${u} ${s!==null&&s>a?o(a,s,"nodata"):w}
      ${t.gaps.map(([m,y])=>o(m,y,"gap"))} ${d}
      ${this.clusters.map(m=>x`<button
          class="mark ${m.events.length>1?"mark-many":""}"
          style="left:${m.x.toFixed(1)}px;--c:${yr[m.top.kind]}"
          title=${m.events.map(y=>`${this.time(y.t)} ${this.eventText(y)}`).join(`
`)}
          aria-label=${`${this.time(m.t)} ${this.eventText(m.top)}`}
          @pointerdown=${()=>this.markDown(m)}
          @pointerup=${()=>this.markUp()}
          @pointerleave=${()=>this.markUp()}
          @contextmenu=${y=>y.preventDefault()}
          @click=${()=>this.markClick(m)}
        >
          ${m.events.length>1?x`<span>${m.events.length}</span>`:w}
        </button>`)}
      <div class="head" style="transform:translateX(${this.xOf(this.dragT??t.playback?.t??t.end).toFixed(1)}px)"></div>`}toggleSheet(t="events"){this._sheet=this._sheet===t||this._sheet&&t==="events"?null:t}toggleFilter(t){let e=new Set(this._filters);e.has(t)?e.delete(t):e.add(t),this._filters=e}where(t){return this.session.roomOf.get(t)?.name??""}renderEvents(){let t=this.session,e=t.t,r=["safety","openings","devices",...t.energy?["energy"]:[]],i=ur(t.shownEvents(!0).filter(s=>t.energy||Ee[s.kind]!=="energy"),this._filters),o=0;return x`<div class="filters">
        ${r.map(s=>x`<button class="fchip" aria-pressed=${this._filters.has(s)} @click=${()=>this.toggleFilter(s)}>${e(`tt_f_${s}`)}</button>`)}
      </div>
      <label class="opt"><input type="checkbox" .checked=${t.follow} @change=${s=>t.setFollow(s.target.checked)} />${e("tt_follow")}</label>
      <label class="opt"><input type="checkbox" .checked=${t.stopImportant} @change=${s=>t.setStopImportant(s.target.checked)} />${e("tt_stop")}</label>
      ${i.length?i.map(s=>o>=300?w:(o+=s.events.length,x`<h4>${this.clockText(s.hour)}</h4>
              ${s.events.map(a=>this.row(yr[a.kind],this.time(a.t),this.eventText(a),this.where(a.entity),()=>t.goTo(a)))}`)):x`<p class="none">${e("tt_no_events")}</p>`}`}row(t,e,r,i,o){return x`<button class="row" @click=${o}>
      <i style="background:${t}"></i><time>${e}</time><span>${r}${i?x`<small>${i}</small>`:w}</span>
    </button>`}awayText(t){let e=this.session.t,r=this.name(t.entity);switch(t.kind){case"alarm":case"appliance":return this.eventText({kind:t.event??"alarm",entity:t.entity});case"door":case"window":return e("tt_away_door",{name:r,n:t.count});case"motion":return e("tt_away_motion",{name:r,n:t.count});case"light_on":return e("tt_away_light",{name:r,d:this.duration(t.ms)});case"window_open":return e("tt_away_open",{name:r,d:this.duration(t.ms)})}}renderAway(){let t=this.session,e=t.t,r=t.playback;this.awayOffer?.version!==t.version&&(this.awayOffer={version:t.version,offer:t.awayOffer()});let i=this.awayOffer.offer,[o,s]=this._awayFrom??i??[t.lastClosed!==null&&t.lastClosed>=r.start?t.lastClosed:Math.max(r.start,t.end-3*36e5),t.end],a=`${t.version}|${o}|${s}`;this.awayCache?.key!==a&&(this.awayCache={key:a,rows:t.away(o,s)});let l=this.awayCache.rows,u=y=>this._awayFrom=y,c=(y,_)=>`${this.clockText(y)} \u2013 ${_>=t.end-6e4?e("tt_now"):this.clockText(_)}`,p=Vt(t.opts.live).h12,d=y=>{let _=y.currentTarget.closest(".when"),k=M=>_.querySelector(`[data-p="${M}"]`)?.value??"";if(k("h")==="")return;let h=p?Number(k("h"))%12+(k("p")==="pm"?12:0):Number(k("h")),b=Kt(`${h}:${String(Number(k("m"))).padStart(2,"0")}`,t.end);b!==null&&u([Math.max(r.start,b),t.end])},g=y=>String(y).padStart(2,"0"),f=p?[12,...Array.from({length:11},(y,_)=>_+1)]:Array.from({length:24},(y,_)=>_),m=x`<span class="when" role="group" aria-label=${e("tt_away_since")}>
      <select data-p="h" aria-label=${e("time_hour")} @change=${d}>
        <option value="">–</option>${f.map(y=>x`<option value=${y}>${p?y:g(y)}</option>`)}
      </select
      >:<select data-p="m" aria-label=${e("time_minute")} @change=${d}>${Array.from({length:12},(y,_)=>x`<option value=${_*5}>${g(_*5)}</option>`)}</select>
      ${p?x`<select data-p="p" aria-label="AM/PM" @change=${d}><option value="am">AM</option><option value="pm">PM</option></select>`:w}
    </span>`;return x`<p class="since">${e("tt_away_since")}:</p>
      <div class="filters">
        ${t.lastClosed!==null&&t.lastClosed>=r.start?x`<button class="fchip" aria-pressed=${o===t.lastClosed} @click=${()=>u([t.lastClosed,t.end])}>${e("tt_away_last")}</button>`:w}
        ${i?x`<button class="fchip" aria-pressed=${o===i[0]&&s===i[1]} @click=${()=>u(i)}>${e("tt_away_quiet",{from:this.time(i[0]),to:this.time(i[1])})}</button>`:w}
        ${m}
      </div>
      <h4>${c(o,s)}</h4>
      ${l.length?l.slice(0,200).map(y=>this.row(co[y.kind],this.time(y.t),this.awayText(y),this.where(y.entity),()=>t.goTo(y))):x`<p class="none">${e("tt_away_none")}</p>`}`}renderDay(){let t=this.session,e=t.t,r=t.playback,i=L(r.t),o=t.daySummary(i),s=L(i-12*36e5),a=this._compare?t.daySummary(s):null;this._compare&&(!a||a.from>s+6e4)&&queueMicrotask(()=>t.ensureLoaded(s));let l=(b,M)=>b&&b.from>M+6e4?e("tt_day_partial",{time:this.time(b.from)}):"",u=(b,M=1)=>b.toLocaleString(this.language,{maximumFractionDigits:M,minimumFractionDigits:M}),c=b=>b>=6e4?`${u(b/36e5)} h`:"\u2013",p=b=>b&&b.tMin!==null&&b.tMax!==null?`${u(b.tMin)}\u2013${u(b.tMax)}\xB0`:"\u2013",d=b=>x`<td>${b?c(b.lightMs):"\u2013"}</td><td>${b?c(b.windowMs):"\u2013"}</td><td>${b?c(b.heatMs):"\u2013"}</td><td>${p(b)}</td>`,g=new Date(i).toLocaleDateString(Wt(this.session?.opts.live)??this.language,{weekday:"short",day:"numeric",month:"numeric",...mt()}),f=b=>b?.energy??null,m=f(o),y=f(a),_=b=>b===void 0?"\u2013":`${u(b)} kWh`,k=b=>b==null?"\u2013":`${Math.round(b*100)} %`,h=this._compare?a?l(a,s):t.loadingDay!==null?e("tt_loading"):"":"";return x`<h4>${e("tt_day_title",{day:g})}</h4>
      ${l(o,i)?x`<p class="since">${l(o,i)}</p>`:w}
      ${h?x`<p class="since">${e("tt_day_before")}: ${h}</p>`:w}
      <div class="filters">
        <button class="fchip" @click=${()=>t.yesterday()}>⟲ ${e("tt_yesterday")}</button>
        <button class="fchip" aria-pressed=${this._compare} @click=${()=>this._compare=!this._compare}>${e("tt_day_compare")}</button>
      </div>
      ${o&&(o.rooms.length||m)?x`${o.rooms.length?x`<table>
                  <thead>
                    <tr><th></th><th>${e("tt_day_light")}</th><th>${e("tt_day_window")}</th><th>${e("tt_day_heat")}</th><th>${e("tt_day_temp")}</th></tr>
                  </thead>
                  <tbody>
                    ${o.rooms.map(b=>x`<tr><th>${b.name}</th>${d(b)}</tr>
                        ${a?x`<tr class="before"><th>${e("tt_day_before")}</th>${d(a.rooms.find(M=>M.roomId===b.roomId))}</tr>`:w}`)}
                  </tbody>
                </table>`:w}
            ${m?x`<div class="energy">
                  ${[["tt_day_pv",_(m.pv),_(y?.pv)],["tt_day_use",_(m.use),_(y?.use)],["tt_day_import",_(m.imp),_(y?.imp)],["tt_day_export",_(m.exp),_(y?.exp)],["tt_day_self",k(m.self),k(y?.self)]].map(([b,M,E])=>x`<span>${e(b)}</span><b>${M}</b>${a?x`<em>${E}</em>`:w}`)}
                </div>`:w}`:x`<p class="none">${e("tt_day_none")}</p>`}`}renderSheet(){let e=this.session.t,r=this._sheet,i=["events","away","day"];return x`<aside class="sheet" role="dialog" aria-label=${e("tt_sheet")} ${In("time-sheet",()=>this._sheet=null)}>
      <header data-pull>
        <i class="pull" aria-hidden="true"></i>
        ${i.map(o=>x`<button class="tab" aria-pressed=${r===o} title=${o==="away"?e("tt_away_title"):w} @click=${()=>this._sheet=o}>${e(o==="events"?"tt_tab_events":o==="away"?"tt_tab_away":"tt_tab_day")}</button>`)}
        <button class="x" title=${e("tt_close")} aria-label=${e("tt_close")} @click=${()=>this._sheet=null}>×</button>
      </header>
      <div class="body">${r==="events"?this.renderEvents():r==="away"?this.renderAway():this.renderDay()}</div>
    </aside>`}render(){let t=this.session;if(!t)return w;let e=t.t,r=t.playback,i=t.state==="ready"&&!!r,o=t.state==="error"?t.error==="no_recorder"?e("tt_no_recorder"):t.error==="unknown_command"?e("tt_restart"):e("tt_error",{error:t.error??"?"}):null,s=r?3600/r.speed:10,a=Math.round((t.end-t.start)/6e4);return x`<div class="frame"></div>
      <div class="clock" role="status" aria-live="off">
        <span class="badge">⏪ ${e("tt_badge")}${this.demo?x`<em class="demo" title=${e("demo_hint")}>${e("demo_chip")}</em>`:w}</span>
        ${i?x`<b class="clock-time"></b><span class="clock-ago"></span>${this._label?x`<span class="happened">${this._label.lines.map(l=>x`<span>${l}</span>`)}</span>`:w}`:x`<span class="clock-msg">${o??`${e("tt_loading")} ${Math.round(t.progress*100)} %`}</span>`}
      </div>
      ${this._toast?x`<div class="toast" role="alert">${e("tt_readonly")}</div>`:w}
      ${i&&this._sheet?this.renderSheet():w}
      <div class="bar">
        <button class="btn prev" ?disabled=${!i} title=${e("tt_prev")} aria-label=${e("tt_prev")} @click=${()=>t.step(-1)}>${jt(ht.prev)}</button>
        <button class="btn play" ?disabled=${!i} title=${e(r?.playing?"tt_pause":"tt_play")} aria-label=${e(r?.playing?"tt_pause":"tt_play")} @click=${()=>t.toggle()}>
          ${jt(r?.playing?ht.pause:ht.play)}
        </button>
        <button class="btn next" ?disabled=${!i} title=${e("tt_next")} aria-label=${e("tt_next")} @click=${()=>t.step(1)}>${jt(ht.next)}</button>
        <div
          class="track ${i?"":"track-wait"}"
          role="slider"
          tabindex="0"
          aria-label=${e("tt_chip")}
          aria-valuemin="0"
          aria-valuemax=${a}
          aria-valuenow=${r?Math.round((r.t-t.start)/6e4):a}
          @pointerdown=${l=>this.onDown(l)}
          @pointermove=${l=>this.onMove(l)}
          @pointerup=${l=>this.onUp(l)}
          @pointercancel=${l=>this.onUp(l)}
        >
          ${i?this.renderTrack():o?x`<em class="msg">${o}</em>`:x`<i class="progress" style="width:${Math.round(t.progress*100)}%"></i>`}
        </div>
        ${o?x`<button class="chip" @click=${()=>{t.load()}}>${e("tt_retry")}</button>`:w}
        <button class="chip range" ?disabled=${!i} title=${e("tt_range_hint")} aria-label=${e("tt_range_hint")} @click=${()=>t.setRange(t.range==="7d"?"24h":"7d")}>
          ${t.range==="7d"?e("tt_days",{n:t.maxDays}):"24 h"}
        </button>
        <button class="btn sheet-btn" ?disabled=${!i} aria-pressed=${!!this._sheet} title=${e("tt_sheet")} aria-label=${e("tt_sheet")} @click=${()=>this.toggleSheet()}>${jt(ht.list)}</button>
        <button class="chip speed" ?disabled=${!i} title=${e("tt_speed",{s:s>=60?"1 min":s>=1?`${Math.round(s)} s`:`${s.toFixed(2).replace(/0$/,"")} s`})} @click=${()=>t.nextSpeed()}>
          ${r?.speed??360}×
        </button>
        <button class="chip live ${t.atNow?"live-now":""}" title=${e("tt_live_hint")} @click=${()=>t.exit()}>
          <i></i>${t.atNow?`${e("tt_now_reached")} \xB7 ${e("tt_live")}`:e("tt_live")}
        </button>
      </div>`}static styles=st`
    ${br}
    :host {
      position: absolute;
      inset: 0;
      z-index: 3;
      pointer-events: none;
      container-type: size;
      container-name: fp3dtt;
      font-family: var(--fp3d-font, system-ui, sans-serif);
      color: var(--fp3d-text, #e6eefc);
      --tt: #ffb020;
    }
    .frame {
      position: absolute;
      inset: 0;
      box-shadow: inset 0 0 0 3px var(--tt);
      border-radius: inherit;
    }
    .clock {
      position: absolute;
      top: calc(10px + var(--fp3d-safe-t, 0px));
      /* the middle of what a room's panel leaves (panel.ts) */
      left: var(--fp3d-tt-mid, 50%);
      transform: translateX(-50%);
      display: grid;
      justify-items: center;
      gap: 1px;
      padding: 6px 16px 7px;
      border-radius: 14px;
      background: var(--fp3d-chrome-solid, #0f1729);
      border: 1px solid rgba(255, 176, 32, 0.55);
      box-shadow: var(--fp3d-shadow, none);
      white-space: nowrap;
      max-width: min(calc(100% - 260px), var(--fp3d-tt-w, 100%));
    }
    /* the menu lies on it (view-places.ts) */
    .clock[data-away] {
      visibility: hidden;
    }
    .badge {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.12em;
      color: var(--tt);
    }
    .demo {
      margin-left: 8px;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
      font-style: normal;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: var(--fp3d-text, #e6eefc);
      cursor: help;
      pointer-events: auto;
    }
    .clock-time {
      font-family: var(--fp3d-title-font, inherit);
      font-size: 24px;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .clock-ago,
    .clock-msg {
      font-size: 12px;
      color: var(--fp3d-muted, #8a9bb8);
      white-space: normal;
      text-align: center;
    }
    /* what happened there: with the time it belongs to, clear of the rows at the foot (#820) */
    .happened {
      display: grid;
      gap: 2px;
      margin-top: 5px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 176, 32, 0.45);
      max-width: 340px;
      font-size: 14px;
      line-height: 1.3;
      white-space: normal;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .toast {
      position: absolute;
      bottom: calc(var(--fp3d-tt-h, 64px) + 4px);
      z-index: 3;
      padding: 7px 12px;
      border-radius: 10px;
      background: var(--fp3d-chrome-solid, #0f1729);
      border: 1px solid rgba(255, 176, 32, 0.55);
      box-shadow: var(--fp3d-shadow, none);
      font-size: 13px;
    }
    .toast {
      left: 50%;
      transform: translateX(-50%);
      color: var(--tt);
      font-weight: 600;
    }
    .bar {
      position: absolute;
      left: 8px;
      right: 8px;
      bottom: 8px;
      height: calc(var(--fp3d-tt-h, 64px) - 16px);
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px;
      border-radius: 14px;
      background: var(--fp3d-chrome-solid, #0f1729);
      border: 1px solid rgba(255, 176, 32, 0.45);
      box-shadow: var(--fp3d-shadow, none);
      pointer-events: auto;
      touch-action: none;
    }
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .btn {
      flex: none;
      width: 36px;
      height: 36px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 10px;
      background: transparent;
    }
    .btn:hover:not(:disabled),
    .sheet-btn[aria-pressed="true"] {
      background: rgba(255, 255, 255, 0.07);
    }
    .sheet-btn[aria-pressed="true"] {
      color: var(--tt);
    }
    .play {
      background: var(--tt);
      color: #1a1200;
    }
    .play:hover:not(:disabled) {
      background: var(--tt);
      filter: brightness(1.1);
    }
    .chip {
      flex: none;
      height: 32px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
      background: transparent;
      font-size: 13px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .live {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-color: var(--fp3d-accent, #37e0ff);
    }
    .live i {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ff3b4f;
    }
    .live-now {
      background: var(--fp3d-accent, #37e0ff);
      color: #04121c;
    }
    .track {
      position: relative;
      flex: 1;
      min-width: 0;
      height: 34px;
      /* a gutter at the end: the handle and the last label stay clear of the chip beside the track (#257) */
      margin: 0 12px 0 4px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.05);
      cursor: pointer;
      outline-offset: 2px;
    }
    /* a fingertip is taller than the track: the touch area reaches above and below it */
    .track::before {
      content: "";
      position: absolute;
      inset: -9px 0;
    }
    .track-wait {
      cursor: default;
      overflow: hidden;
    }
    .track i {
      position: absolute;
      top: 0;
      bottom: 0;
      overflow: hidden;
    }
    .track i span {
      position: absolute;
      left: 4px;
      bottom: 2px;
      font-size: 10px;
      font-style: normal;
      white-space: nowrap;
      color: var(--fp3d-muted, #8a9bb8);
    }
    .night {
      background: rgba(40, 60, 140, 0.35);
    }
    .nodata {
      background: rgba(140, 150, 170, 0.28);
    }
    .loading {
      background: repeating-linear-gradient(135deg, rgba(255, 176, 32, 0.22) 0 6px, transparent 6px 12px);
    }
    .loading span {
      color: var(--tt) !important;
    }
    .gap {
      background: repeating-linear-gradient(135deg, rgba(160, 170, 190, 0.32) 0 4px, transparent 4px 8px);
    }
    .progress {
      left: 0;
      background: rgba(255, 176, 32, 0.4);
      transition: width 0.2s;
    }
    .msg {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      padding: 0 10px;
      font-size: 12px;
      font-style: normal;
      color: var(--fp3d-muted, #8a9bb8);
      overflow: hidden;
    }
    .tick {
      position: absolute;
      top: 0;
      width: 1px;
      height: 5px;
      background: rgba(200, 215, 240, 0.28);
      pointer-events: none;
    }
    .tick-major {
      height: 9px;
      background: rgba(200, 215, 240, 0.5);
    }
    .tick-day {
      height: 100%;
      background: rgba(255, 176, 32, 0.45);
    }
    .tick span {
      position: absolute;
      left: 3px;
      top: 22px;
      font-size: 10px;
      line-height: 11px;
      font-weight: 500;
      color: var(--fp3d-muted, #8a9bb8);
      white-space: nowrap;
    }
    .tick-day span {
      color: var(--tt);
      font-weight: 700;
    }
    .mark {
      position: absolute;
      top: 6px;
      width: 14px;
      height: 14px;
      margin-left: -7px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid var(--fp3d-chrome-solid, #0f1729);
      background: var(--c);
      box-shadow: 0 0 0 1px var(--c);
      z-index: 1;
    }
    .mark-many {
      width: 18px;
      height: 18px;
      margin-left: -9px;
      top: 4px;
    }
    .mark span {
      display: block;
      font-size: 9px;
      font-weight: 800;
      line-height: 14px;
      color: #0a0f1c;
    }
    .head {
      position: absolute;
      left: -1px;
      top: -5px;
      bottom: -5px;
      width: 3px;
      border-radius: 2px;
      background: var(--tt);
      box-shadow: 0 0 6px var(--tt);
      pointer-events: none;
      z-index: 2;
      will-change: transform;
    }
    .head::after {
      content: "";
      position: absolute;
      left: -5px;
      bottom: -6px;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: var(--tt);
    }
    .sheet {
      position: absolute;
      top: calc(78px + var(--fp3d-safe-t, 0px));
      right: 8px;
      bottom: calc(var(--fp3d-tt-h, 64px) + 4px);
      width: min(380px, calc(100% - 16px));
      box-sizing: border-box;
      display: grid;
      grid-template-rows: auto 1fr;
      border-radius: 14px;
      background: var(--fp3d-chrome-solid, #0f1729);
      border: 1px solid rgba(255, 176, 32, 0.45);
      box-shadow: var(--fp3d-shadow, none);
      pointer-events: auto;
      z-index: 2;
      font-size: 13px;
      overflow: hidden;
    }
    .sheet header {
      display: flex;
      gap: 4px;
      padding: 8px 8px 6px;
      border-bottom: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
    }
    .pull {
      display: none;
    }
    @media ${ot(ve)} {
      .sheet header {
        position: relative;
        padding-top: 18px;
        touch-action: none;
      }
      .pull {
        display: block;
        position: absolute;
        top: 7px;
        left: calc(50% - 20px);
        ${ot(Vn)}
      }
    }
    .tab {
      flex: 1 1 auto;
      min-width: 0;
      padding: 6px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tab[aria-pressed="true"] {
      background: rgba(255, 176, 32, 0.18);
      color: var(--tt);
    }
    .x {
      flex: none;
      width: 30px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      font-size: 18px;
    }
    .body {
      overflow-y: auto;
      padding: 8px 10px 12px;
      overscroll-behavior: contain;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 6px;
    }
    .fchip {
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
      background: transparent;
      font-size: 12px;
    }
    .fchip[aria-pressed="true"] {
      border-color: var(--tt);
      background: rgba(255, 176, 32, 0.14);
    }
    .when {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      font-size: 12px;
      color-scheme: dark;
    }
    .when select {
      font: inherit;
      color: inherit;
      background: transparent;
      border: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
      border-radius: 999px;
      padding: 3px 4px;
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--fp3d-muted, #8a9bb8);
      margin: 2px 0;
    }
    .since {
      margin: 0 0 4px;
      font-size: 12px;
      color: var(--fp3d-muted, #8a9bb8);
    }
    .sheet h4 {
      margin: 10px 0 4px;
      font-size: 12px;
      font-weight: 700;
      color: var(--tt);
    }
    .row {
      display: grid;
      grid-template-columns: 10px 44px 1fr;
      align-items: start;
      gap: 6px;
      width: 100%;
      padding: 5px 4px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      text-align: left;
      font-size: 13px;
    }
    .row:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    .row i {
      width: 8px;
      height: 8px;
      margin-top: 5px;
      border-radius: 50%;
    }
    .row time {
      font-variant-numeric: tabular-nums;
      color: var(--fp3d-muted, #8a9bb8);
    }
    .row small {
      display: block;
      font-size: 11px;
      color: var(--fp3d-muted, #8a9bb8);
    }
    .none {
      color: var(--fp3d-muted, #8a9bb8);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 4px 3px;
      text-align: right;
      white-space: nowrap;
    }
    th:first-child {
      text-align: left;
      max-width: 110px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    thead th {
      font-weight: 600;
      color: var(--fp3d-muted, #8a9bb8);
    }
    tbody tr:not(.before) {
      border-top: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
    }
    .before {
      color: var(--fp3d-muted, #8a9bb8);
      font-size: 11px;
    }
    .before th {
      font-weight: 400;
      padding-left: 10px;
    }
    .energy {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 4px 12px;
      margin-top: 12px;
      padding-top: 8px;
      border-top: 1px solid var(--fp3d-line, rgba(120, 170, 255, 0.16));
      font-variant-numeric: tabular-nums;
    }
    .energy b {
      text-align: right;
    }
    .energy em {
      font-style: normal;
      text-align: right;
      color: var(--fp3d-muted, #8a9bb8);
    }
    /* phones and narrow cards: two rows, the track and the way back to the present on top, the buttons below (#257);
       the bar grows upwards from the bottom edge (the safe area included), never past it */
    @container fp3dtt ((max-width: 700px) or ((orientation: portrait) and (max-width: 1000px))) {
      .bar {
        flex-wrap: wrap;
        align-content: center;
        justify-content: center;
        row-gap: 3px;
        height: auto;
        bottom: calc(8px + var(--fp3d-safe-b, env(safe-area-inset-bottom, 0px)));
        padding: 6px 8px;
      }
      /* the line break between the two rows */
      .bar::after {
        content: "";
        order: -1;
        flex: 1 0 100%;
        height: 0;
      }
      .track {
        order: -2;
        flex: 1 1 0;
        margin: 14px 4px 0 0;
      }
      .live {
        order: -1;
        margin-top: 14px;
      }
      .chip {
        padding: 0 9px;
      }
      .clock {
        top: calc(8px + var(--fp3d-safe-t, 0px));
        padding: 4px 12px 5px;
        max-width: min(calc(100% - 120px), var(--fp3d-tt-w, 100%));
      }
      .clock-time {
        font-size: 19px;
      }
      .sheet {
        top: calc(64px + var(--fp3d-safe-t, 0px));
      }
    }
    /* a phone: beside the view's clock, which is at the left (#754) */
    @container fp3dtt (max-width: 600px) {
      .clock {
        left: auto;
        right: 10px;
        transform: none;
      }
    }
    @media (pointer: coarse) {
      .btn,
      .x {
        min-width: 44px;
        min-height: 44px;
      }
      .chip,
      .track {
        min-height: 44px;
      }
    }
  `};zn("fp3d-time-bar",Te);var Pe="home3d-prefs",_r=()=>({at:0,device:new Map,home:new Map,far:[]}),O=globalThis.__fp3dChanges??={load:null,hosts:new Set,waiting:_r(),timer:void 0,quiet:0},mo=250;function fo(){O.waiting.at||=Date.now(),clearTimeout(O.timer),O.timer=setTimeout(()=>{let n=O.waiting;O.waiting=_r(),O.load?.().then(t=>t.settle(n)).catch(()=>{})},mo)}var go=()=>!!O.load&&!O.quiet;function vr(n,t,e){!go()||t===e||(O.waiting.device.has(n)||O.waiting.device.set(n,t),fo())}function wr(n,t){try{let e=localStorage.getItem(n);t===null?localStorage.removeItem(n):localStorage.setItem(n,t),vr(n,e,t)}catch{}}var bo=globalThis.__fp3dLanguages??={extra:new Map,pending:new Map},{extra:Ml,pending:El}=bo;var yo="M12 3.5s-5.5 6-5.5 10.2a5.5 5.5 0 0 0 11 0C17.5 9.5 12 3.5 12 3.5z",Oe="M13 3L5.5 13.5H11L10 21l8-11h-5.5z",xr="M6 21V4h12v17M4 21h16M14.5 12.5h.01",kr="M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM5.5 20.5c0-4 2.6-7 6.5-7s6.5 3 6.5 7",Hl={temperature:"M14 14.2V5.5a2.5 2.5 0 0 0-5 0v8.7a4.3 4.3 0 1 0 5 0zM11.5 9v8M17.5 6H20M17.5 9.5H20",humidity:`${yo}M9.5 14.2a2.6 2.6 0 0 0 2.5 2.6`,moisture:"M8.5 4S4.5 8.6 4.5 11.4a4 4 0 0 0 8 0C12.5 8.6 8.5 4 8.5 4zM17 11s-2.6 3-2.6 4.9a2.6 2.6 0 0 0 5.2 0C19.6 14 17 11 17 11zM4 20.5h8",power:Oe,energy:"M4.5 17a8 8 0 1 1 15 0zM12 14l3.5-4.5M7.5 13.5h.01M12 9h.01",current:Oe,voltage:Oe,battery:"M4 8h14v8H4zM18 10.5h2.5v3H18M7 10.8v2.4M10 10.8v2.4M13 10.8v2.4",illuminance:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4",carbon_dioxide:"M7 16.5a4 4 0 0 1 .4-8A5 5 0 0 1 17 9.6a3.5 3.5 0 0 1 0 6.9zM9.5 20h.01M13 20.5h.01",pressure:"M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 12l3.5-3M8 15.5h8",motion:"M13 4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 9.5l-3.5 2-1 3M12 9.5l1.5 4.5 3 2.5.5 4M12 9.5l3 2.5h3M12.5 14.5L9 20.5",occupancy:kr,presence:kr,door:xr,garage_door:"M4 20V9l8-5 8 5v11M7 20v-8h10v8M7 14.5h10M7 17h10",opening:xr,window:"M5 4h14v16H5zM12 4v16M5 12h14",smoke:"M12 20.5a5.5 5.5 0 0 0 5.5-5.5c0-4-4-5.5-3.5-10-3 1.5-4.5 4-4.3 6.5-1-.5-1.6-1.4-1.7-2.5C6.8 11 6.5 13 6.5 15a5.5 5.5 0 0 0 5.5 5.5z",sound:"M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4",vibration:"M9 5h6v14H9zM5 9v6M19 9v6M2.5 11v2M21.5 11v2",duration:"M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7.5V12l3 2"};var wo=new Map;function He(n,t){return wo.get(t)??xo(n,t)}function xo(n,t){let e=n.entities?.[t]?.device_id;return e?(ko(n.entities??{}).get(e)??[]).filter(r=>["motion","occupancy","presence"].includes(String(n.states[r]?.attributes.device_class))):[]}var Sr=new WeakMap;function ko(n){let t=Sr.get(n);if(!t){t=new Map;for(let e of Object.values(n)){if(!e.device_id||!e.entity_id.startsWith("binary_sensor."))continue;let r=t.get(e.device_id);r||t.set(e.device_id,r=[]),r.push(e.entity_id)}Sr.set(n,t)}return t}var So=(n,t)=>[n[0]-t[0],n[1]-t[1]],Mo=(n,t)=>[n[0]+t[0],n[1]+t[1]];var Eo=n=>Math.hypot(n[0],n[1]),Ao=n=>{let t=Eo(n)||1;return[n[0]/t,n[1]/t]};function Mr(n,t,e){if(n.wall){let i=e.find(a=>a.id===n.wall);if(!i||Math.hypot(i.b[0]-i.a[0],i.b[1]-i.a[1])<.05)return null;let o=Ao(So(i.b,i.a));return{room:{id:n.room_id,name:"",area_id:null,points:[i.a,i.b,Mo(i.a,[-o[1],o[0]])]},edge:0}}let r=t.find(i=>i.id===n.room_id);return r&&n.edge<r.points.length?{room:r,edge:n.edge}:null}var Ce=new Set(["front","front_glass","sidelight","sidelights"]);function Er(n,t){if(t.type==="garage"||t.type==="door"&&t.style&&Ce.has(t.style))return!0;let e=Mr(t,n.rooms,n.walls??[]);if(!e)return!0;let r=e.room.points,i=r[e.edge],o=r[(e.edge+1)%r.length],s=Math.hypot(o[0]-i[0],o[1]-i[1]);if(s<1e-6)return!0;let a=[(o[0]-i[0])/s,(o[1]-i[1])/s],l=p=>[i[0]+a[0]*t.offset-a[1]*p,i[1]+a[1]*t.offset+a[0]*p],u=(p,d)=>n.rooms.some(g=>g.id!==d&&g.points.length>=3&&H(p,g.points));if(t.wall)return!u(l(.4))||!u(l(-.4));let c=H(l(.05),r)?-1:1;return![.1,.25,.4].some(p=>u(l(c*p),t.room_id))}var Ro=new Set(["person","device_tracker","zone","camera","scene","script","button","input_button","update","event","image","tts","stt","notify","conversation","automation","calendar","todo"]),$o=new Set(["light","cover","switch","fan","lock","climate","media_player","binary_sensor","sensor","vacuum","alarm_control_panel","water_heater","input_boolean","humidifier","valve"]),To=600,Ne=n=>n.slice(0,n.indexOf("."));function Po(n,t){let e=n.states[t];return!t.startsWith("sensor.")||!e||e.attributes.state_class!=="measurement"?!1:Number.isFinite(Number(e.state))||e.state==="unavailable"||e.state==="unknown"}var Ar=new Set(["geocoded_location","location"]),Oo=/location|address|geocoded|ssid|bssid|standort|adresse/i;function Ho(n,t){let e=n.states[t]?.attributes??{},r=n.entities?.[t]?.translation_key??"";return Ar.has(String(e.device_class??""))||Ar.has(r)||"latitude"in e||"longitude"in e?!0:e.unit_of_measurement||e.state_class?!1:Oo.test(`${t} ${String(e.friendly_name??"")} ${r}`)}function Rr(n){let t=n.show_rules;return[t?.icon,t?.card].flatMap(e=>Array.isArray(e?.conditions)?e.conditions:[]).flatMap(e=>e?.type==="state"&&typeof e.entity=="string"?[e.entity]:[])}function Co(n){let t=new Set,e=r=>{r&&(r.startsWith("person.")||r.startsWith("device_tracker."))&&t.add(r)};for(let r of n.floors){for(let i of r.furniture)[i.show_when?.entity,...Rr(i)].forEach(e);for(let i of r.placements)Rr(i).forEach(e)}return[...t]}function Tr(n){let t=new Set;for(let e of Object.values(n.states))if(e.entity_id.startsWith("person.")&&Array.isArray(e.attributes.device_trackers))for(let r of e.attributes.device_trackers)typeof r=="string"&&t.add(r);return t}function No(n,t=Tr(n)){let e=new Set;for(let r of t){let i=n.entities?.[r]?.device_id;i&&e.add(i)}return e}function Ie(n,t,e,r=To){let i=new Set(t.presence.flatMap(h=>[h.person,h.sensor]).filter(h=>!!h)),o=Tr(n);for(let h of o)i.add(h);let s=No(n,o),a=new Set(Co(t)),l=new Set([...e.cars??[],...a].filter(h=>(a.has(h)||h.startsWith("device_tracker.")&&!i.has(h))&&!!n.states[h])),u=new Set(t.floors.flatMap(h=>h.rooms.map(b=>b.area_id)).filter(h=>!!h)),c=[];for(let[h,b]of Object.entries(n.entities??{})){if(!b.area_id&&b.device_id){let M=n.devices?.[b.device_id];if(!M?.area_id||!u.has(M.area_id))continue}else if(!b.area_id||!u.has(b.area_id))continue;b.hidden||b.entity_category||!$o.has(Ne(h))||c.push(h)}let p=Object.keys(n.states).filter(h=>h.startsWith("weather.")),d=t.floors.flatMap(h=>h.placements.filter(b=>b.entity_id.startsWith("camera.")).flatMap(b=>He(n,b.entity_id))),g=[...new Set([...l,...e.entities,...d,"sun.sun",...t.settings.weather_entity?[t.settings.weather_entity]:[],...t.settings.outage_entity?[t.settings.outage_entity]:[],...p.slice(0,1),...c])],f=[],m=g.filter(h=>{if(!h.includes(".")||!n.states[h])return!1;if(l.has(h))return!0;if(Ro.has(Ne(h))||i.has(h))return!1;let b=n.entities?.[h]?.device_id;return b&&s.has(b)||Ho(n,h)?(f.push(h),!1):!0}),y=m.slice(0,r),_=y.filter(h=>Po(n,h)),k=new Set(_);return{entities:y.filter(h=>!k.has(h)),stats:_,overflow:m.slice(r),cars:y.filter(h=>l.has(h)),hidden:f}}var $r={smoke:"smoke",gas:"gas",carbon_monoxide:"co",moisture:"water"};function Io(n,t){return t.type!=="door"||t.wall||t.style&&!Ce.has(t.style)?!1:(!!t.style||n.rooms.some(e=>e.id===t.room_id))&&Er(n,t)}function Le(n,t,e){let r=new Map,i=new Map(e.furniture);for(let o of t.floors)for(let s of o.furniture){if(!dn(s.type))continue;let a=i.get(s.id)?.power,l=o.placements.find(c=>n.states[c.entity_id]?.attributes.device_class==="power"&&Math.hypot(c.x-s.x,c.z-s.z)<=1.2)?.entity_id,u=a??l;u&&!r.has(u)&&r.set(u,s)}return r}function Pr(n,t,e,r){let i=new Map,o=(a,l)=>{a&&r.has(a)&&!i.has(a)&&i.set(a,l)},s=new Map(e.openings);for(let a of t.floors)for(let l of a.openings){let u=s.get(l.id);if(u)if(l.type==="garage")for(let c of[u.contact,u.cover])o(c,"garage");else if(l.type==="door"){if(Io(a,l))for(let c of[u.contact,u.contact2])o(c,"door")}else[u.contact,u.tilt,u.contact2,u.tilt2].filter(p=>!!p&&r.has(p)).forEach((p,d)=>o(p,d?"window_more":"window"))}for(let a of Le(n,t,e).keys())o(a,"washer");for(let a of t.floors)for(let l of a.placements)if(l.entity_id.startsWith("camera."))for(let u of He(n,l.entity_id))o(u,"camera");for(let a of r){if(i.has(a))continue;let l=Ne(a),u=String(n.states[a]?.attributes.device_class??"");l==="lock"?o(a,"lock"):l==="alarm_control_panel"?o(a,"alarm"):l==="vacuum"?o(a,"robot"):l==="weather"?o(a,"weather"):l==="cover"&&(u==="garage"||u==="gate")?o(a,"garage"):l==="binary_sensor"&&($r[u]?o(a,$r[u]):u==="garage_door"?o(a,"garage"):u==="motion"&&o(a,"motion"))}return i}var Lo={light:["brightness","color_mode","rgb_color","color_temp_kelvin"],cover:["current_position","current_tilt_position"],climate:["hvac_action","current_temperature","temperature"],media_player:["media_title","media_artist","app_name","source","volume_level"],weather:["cloud_coverage","wind_speed","wind_speed_unit"],vacuum:["current_room"],fan:[],alarm_control_panel:[],lock:[],water_heater:[]};function Fo(n,t){if(n==="rgb_color")return Array.isArray(t)&&t.every(e=>typeof e=="number")?t.map(e=>Math.round(e)):null;if(typeof t!="number"||!Number.isFinite(t))return t;switch(n){case"brightness":return Math.max(0,Math.min(255,Math.round(Math.round(t/255*50)*2*255/100)));case"color_temp_kelvin":return Math.round(t/50)*50;case"current_position":case"current_tilt_position":case"cloud_coverage":return Math.round(t);case"volume_level":return Math.round(Math.round(t*20)*5)/100;case"current_temperature":case"temperature":case"wind_speed":return Math.round(t*10)/10;default:return t}}function Do(n){return n==="home"||n==="unavailable"||n==="unknown"?n:"not_home"}function Fe(n){let t=n.entity_id.slice(0,n.entity_id.indexOf("."));if(t==="device_tracker"||t==="person")return{s:Do(n.state),a:null};let e=Lo[t];if(!e?.length)return{s:n.state,a:null};let r={};for(let i of e){let o=n.attributes[i];if(o==null)continue;let s=Fo(i,o);s!=null&&(r[i]=s)}return{s:n.state,a:Object.keys(r).length?r:null}}var De=3e5,Or=2e4,zo=[6e4,De,15*6e4,36e5],Wo=(n,t)=>n.startsWith("sensor.")&&t.state!==""&&Number.isFinite(Number(t.state));function Vo(n,t){let e=[];for(let r of n){let i=e[e.length-1];i&&Math.floor(i.t/t)===Math.floor(r.t/t)?e[e.length-1]=r:e.push(r);let o=e[e.length-2];o&&o.k===e[e.length-1].k&&e.pop()}return e}var Gt=class{ids;seen=new Map;lastKey=new Map;startStates;startedAt;seeded=new Set;rows=new Map;count=0;constructor(t,e,r=Date.now()){this.ids=t,this.startStates=e,this.startedAt=r;for(let i of t)this.seen.set(i,e[i]),e[i]&&this.lastKey.set(i,D(Fe(e[i])))}get pending(){return this.count}record(t,e){for(let r of this.ids){let i=t[r];if(i===this.seen.get(r)||(this.seen.set(r,i),!i))continue;let o=Fe(i),s=D(o);if(this.lastKey.get(r)===s)continue;let a=this.rows.get(r),l=a?.[a.length-1],u=Date.parse(i.last_updated??i.last_changed??""),c=Math.max(Number.isFinite(u)?Math.min(e,u):e,l?.t??-1/0);if(l&&Wo(r,i)&&Math.floor(l.t/De)===Math.floor(c/De)){a[a.length-1]={t:c,v:o,k:s},this.lastKey.set(r,s);continue}this.lastKey.set(r,s),a?a.push({t:c,v:o,k:s}):this.rows.set(r,[{t:c,v:o,k:s}]),this.count++}this.count>Or&&this.compact()}compact(){for(let t of zo){let e=0;for(let[r,i]of this.rows){let o=Vo(i,t);this.rows.set(r,o),e+=o.length}if(this.count=e,e<=Or/2)return}}flush(t,e){let r=0,i=0;for(let o of this.ids){if(this.seeded.has(o)||t.tracks.has(o)||t.series.has(o))continue;this.seeded.add(o);let s=this.startStates[o],a=[...s?[{t:this.startedAt,v:Fe(s)}]:[],...this.rows.get(o)??[]],l=nr(o,a);this.rows.delete(o),l&&(t.tracks.set(o,l),t.missing.delete(o),i++,r+=l.times.length)}for(let[o,s]of this.rows){let a=t.tracks.get(o);if(a){r+=xe(a,s);continue}let l=t.series.get(o);l&&(r+=er(l,s.map(u=>({t:u.t,value:Number(u.v.s)}))))}return this.rows=new Map,this.count=0,t.end=Math.max(t.end,e),{added:r,created:i}}};function Hr(n,t,e){if(!(t.state==="opening"||t.state==="closing")||t.pos===null||!e||e.pos===null)return t.pos;let i=e.t-t.t;return!(i>0)||i>18e4||n<=t.t?t.pos:n>=e.t?e.pos:Math.round(t.pos+(e.pos-t.pos)*(n-t.t)/i)}var A=Math.PI/180;function qt(n,t,e){let r=(e/864e5+24405875e-1-2451545)/36525,i=(280.46646+r*(36000.76983+r*3032e-7))%360,o=357.52911+r*(35999.05029-1537e-7*r),s=.016708634-r*(42037e-9+1267e-10*r),a=Math.sin(o*A)*(1.914602-r*(.004817+14e-6*r))+Math.sin(2*o*A)*(.019993-101e-6*r)+Math.sin(3*o*A)*289e-6,l=125.04-1934.136*r,u=i+a-.00569-.00478*Math.sin(l*A),p=23+(26+(21.448-r*(46.815+r*(59e-5-r*.001813)))/60)/60+.00256*Math.cos(l*A),d=Math.asin(Math.sin(p*A)*Math.sin(u*A)),g=Math.tan(p/2*A)**2,f=4/A*(g*Math.sin(2*i*A)-2*s*Math.sin(o*A)+4*s*g*Math.sin(o*A)*Math.cos(2*i*A)-.5*g*g*Math.sin(4*i*A)-1.25*s*s*Math.sin(2*o*A)),y=(((e/6e4%1440+1440)%1440+f+4*t)%1440+1440)%1440,_=(y/4<0?y/4+180:y/4-180)*A,k=n*A,h=Math.min(1,Math.max(-1,Math.sin(k)*Math.sin(d)+Math.cos(k)*Math.cos(d)*Math.cos(_))),b=Math.acos(h),M=90-b/A;M+=Bo(M);let E=Math.cos(k)*Math.sin(b),T=180;if(Math.abs(E)>1e-9){let yt=Math.acos(Math.min(1,Math.max(-1,(Math.sin(k)*Math.cos(b)-Math.sin(d))/E)))/A;T=_>0?(yt+180)%360:(540-yt)%360}return{elevation:M,azimuth:T}}function Bo(n){if(n>85)return 0;let t=Math.tan(n*A);return(n>5?58.1/t-.07/t**3+86e-6/t**5:n>-.575?1735+n*(-518.2+n*(103.4+n*(-12.79+n*.711))):-20.772/t)/3600}function ze(n,t,e){return qt(n,t,e).elevation<-.833}function Cr(n,t,e,r,i=5*6e4){let o=[],s=null;for(let a=e;a<=r;a+=i){let l=ze(n,t,a);l&&s===null&&(s=a),!l&&s!==null&&(o.push([s,a]),s=null)}return s!==null&&o.push([s,r]),o}var Zt=class extends Error{constructor(t){super(`Time travel is read-only: ${t}`),this.name="ReplayReadOnly"}},Uo=new Set(["home_3d/building/get","home_3d/image/get","home_3d/packs/list","home_3d/timetravel/history","config/area_registry/list","history/history_during_period","recorder/statistics_during_period"]),Ko=new Set(["home_3d/building/subscribe"]),We={light:["brightness","color_mode","rgb_color","color_temp_kelvin","color_temp","hs_color","xy_color","rgbw_color","rgbww_color","effect"],cover:["current_position","current_tilt_position"],climate:["hvac_action","current_temperature","temperature","target_temp_high","target_temp_low","current_humidity","preset_mode","fan_mode"],media_player:["media_title","media_artist","media_album_name","app_name","app_id","source","volume_level","is_volume_muted","entity_picture","media_content_id","media_duration","media_position","media_position_updated_at","media_series_title","media_season","media_episode","media_channel"],weather:["cloud_coverage","wind_speed","wind_speed_unit","temperature","humidity","pressure","wind_bearing","visibility","dew_point","uv_index","apparent_temperature","precipitation"],fan:["percentage","preset_mode","oscillating","direction"],vacuum:["battery_level","status","fan_speed"],water_heater:["current_temperature","temperature","operation_mode"],humidifier:["humidity","current_humidity","mode"],alarm_control_panel:["changed_by"],lock:["changed_by"],device_tracker:["latitude","longitude","gps_accuracy","altitude","course","speed","vertical_accuracy","battery_level","ip","host_name","mac","zone","in_zones"],sun:["elevation","azimuth","rising","next_rising","next_setting","next_dawn","next_dusk","next_noon","next_midnight"]},Nr=["person.","device_tracker."],Ve=n=>n.slice(0,n.indexOf("."));function Yt(n,t){if(!t?.some(r=>r in n))return n;let e={...n};for(let r of t)delete e[r];return e}function Xt(n){throw typeof window<"u"&&window.dispatchEvent(new CustomEvent("fp3d-replay-blocked",{detail:{what:n}})),new Zt(n)}function jo(n,t){let e=n,r={...n,states:t};r.callService=(i,o)=>Xt(`${i}.${o}`),r.callWS=i=>Uo.has(String(i.type))?n.callWS(i):Xt(String(i.type)),r.connection={subscribeMessage:(i,o)=>Ko.has(String(o.type))?n.connection.subscribeMessage(i,o):Promise.reject(new Zt(String(o.type)))};for(let i of["callApi","callApiRaw"]){let o=e[i];typeof o=="function"&&(r[i]=(s,...a)=>String(s).toUpperCase()==="GET"?o.call(n,s,...a):Xt(`${s} ${String(a[0])}`))}for(let i of["sendWS","fetchWithAuth"])i in e&&(r[i]=()=>Xt(i));return r}var Go=new Set(["light","switch","input_boolean","binary_sensor","fan"]),Jt=class{timeline;cursor;requested;allowed;trackAt=new Map;location;slots=new Map;steps=new Map;live=null;frozen;base=null;states={};hass=null;pulses=[];constructor(t,e){this.timeline=t,this.cursor=new Q(t),this.cursor.tracks.forEach((i,o)=>this.trackAt.set(i.id,o)),this.location=e.location??null,this.frozen=e.states??null;let r=new Set([...e.allowed??[]].filter(i=>i.startsWith("device_tracker.")||i.startsWith("person.")));this.allowed=r,this.requested=[...new Set([...e.requested,...t.tracks.keys(),...t.series.keys()])].filter(i=>r.has(i)||!Nr.some(o=>i.startsWith(o)))}refresh(){let t=this.cursor.t;this.cursor=new Q(this.timeline),this.trackAt.clear(),this.cursor.tracks.forEach((e,r)=>this.trackAt.set(e.id,r)),Number.isFinite(t)&&this.cursor.at(t)}hassAt(t,e,r=!0){let i=this.frozen??=t.states,o=!1;if(!this.base){this.base={};for(let[l,u]of Object.entries(i))Nr.some(c=>l.startsWith(c))||(this.base[l]=l.startsWith("camera.")&&u.attributes.entity_picture?{...u,attributes:Yt(u.attributes,["entity_picture","access_token"])}:u);o=!0}this.sameContext(t)||(this.live=t,o=!0);let s=!r&&e>this.cursor.t&&Number.isFinite(this.cursor.t)?this.cursor.idx.slice():null;this.cursor.at(e),this.pulses=s?this.findPulses(s):[];let a=[];for(let l of this.requested){let u=this.slots.get(l),c=this.slot(l,e,i[l],u);c!==u&&(this.slots.set(l,c),a.push(l))}if(!o&&!a.length&&this.hass)return this.hass;if(o){this.states={...this.base};for(let l of this.requested){let u=this.slots.get(l);u&&(this.states[l]=u.obj)}}else{this.states={...this.states};for(let l of a)this.states[l]=this.slots.get(l).obj}return this.hass=jo(this.live,this.states),this.hass}findPulses(t){let e=[],r=this.cursor.idx;for(let i=0;i<r.length;i++){let o=t[i],s=r[i];if(o<0||s-o<2)continue;let a=this.cursor.tracks[i];if(!Go.has(Ve(a.id)))continue;let l=a.values[a.vals[o]].s;if(a.values[a.vals[s]].s===l){for(let u=o+1;u<s;u++)if(a.values[a.vals[u]].s!==l){e.push(a.id);break}}}return e}sameContext(t){let e=this.live;if(!e)return!1;if(e===t)return!0;let r=t;for(let i in r)if(i!=="states"&&r[i]!==e[i])return!1;for(let i in e)if(!(i in r))return!1;return!0}slot(t,e,r,i){let o=this.allowed.has(t)?void 0:r,s=this.trackAt.get(t),a=this.timeline.series.get(t),l,u;if(t==="sun.sun"&&this.location){let c=qt(this.location.lat,this.location.lon,e),p=Math.round(c.elevation*2)/2,d=Math.round(c.azimuth*2)/2,g=qt(this.location.lat,this.location.lon,e+6e5).elevation>c.elevation;l=`${p}|${d}|${g}`,u=()=>({entity_id:t,state:c.elevation>-.833?"above_horizon":"below_horizon",attributes:{...Yt(o?.attributes??{},We.sun),elevation:p,azimuth:d,rising:g}})}else if(s!==void 0&&this.cursor.idx[s]>=0){let c=this.cursor.tracks[s],p=this.cursor.idx[s],d=c.values[c.vals[p]],g=t.startsWith("cover.")?this.coverPos(c,p,e):null;l=g===null?`${p}`:`${p}:${g}`,u=()=>{let f={...Yt(o?.attributes??{},We[Ve(t)]),...d.a??{}};g!==null&&(f.current_position=g),t==="sun.sun"&&f.elevation===void 0&&Object.assign(f,{elevation:d.s==="above_horizon"?25:-12,azimuth:180});let m=c.since[p];return m>this.timeline.start?{entity_id:t,state:d.s,attributes:f,last_changed:new Date(m).toISOString()}:{entity_id:t,state:d.s,attributes:f}}}else if(a){let c=G(a,e),p=this.stepOf(t,a,o),d=jn(c,p);l=`n${d}`,u=()=>({entity_id:t,state:d,attributes:o?.attributes??{},last_changed:new Date(e).toISOString()})}else l="none",u=()=>({entity_id:t,state:"unknown",attributes:Yt(o?.attributes??{},We[Ve(t)])});return i&&i.key===l&&i.attrs===o?.attributes?i:{key:l,attrs:o?.attributes,obj:u()}}coverPos(t,e,r){let i=t.values[t.vals[e]];if(i.s!=="opening"&&i.s!=="closing")return null;let o=a=>typeof a.a?.current_position=="number"?a.a.current_position:null,s=e+1<t.times.length?{t:t.times[e+1],pos:o(t.values[t.vals[e+1]])}:null;return Hr(r,{t:t.times[e],state:i.s,pos:o(i)},s)}stepOf(t,e,r){let i=this.steps.get(t);if(i===void 0){let o=e.mean.find(s=>!Number.isNaN(s))??0;i=Kn(r?.attributes.unit_of_measurement,this.live?.entities?.[t]?.display_precision,o),this.steps.set(t,i)}return i}rows(t,e,r){let i={};for(let o of t){let s=this.timeline.tracks.get(o);if(!s)continue;let a=[];for(let l=Math.max(0,R(s.times,e));l<s.times.length&&s.times[l]<=r;l++)a.push({s:s.values[s.vals[l]].s,lu:s.times[l]/1e3});a.length&&(i[o]=a)}return i}};var Ir=new Set(["cleaning","paused","returning"]),qo=new Set(["","unknown","unavailable","none","null"]);function Lr(n,t,e){if(!n)return[];let r=u=>n.values[n.vals[u]].s,i=R(n.times,e);if(i<0||!Ir.has(r(i)))return[];let o=i;for(;o>0&&Ir.has(r(o-1));)o--;let s=n.times[o],a=[],l=u=>{let c=typeof u=="string"?u.trim():"";!qo.has(c.toLowerCase())&&a[a.length-1]!==c&&a.push(c)};if(t){let u=Math.max(0,R(t.times,s));for(t.times[u]<s-6e4&&u++;u<t.times.length&&t.times[u]<=e;u++)l(t.values[t.vals[u]].s)}else for(let u=o;u<=i;u++)l(n.values[n.vals[u]].a?.current_room);return a}var Be=n=>n.slice(0,n.indexOf("."));function Yo(n,t){let e=n.entities?.[t];return e?e.area_id??(e.device_id?n.devices?.[e.device_id]?.area_id??null:null):null}function Ue(n,t){let e=new Map(t.furniture),r=n.floors.flatMap(i=>i.furniture.filter(o=>ee(o.type)).map(o=>e.get(o.id)?.entity));return new Set(r.filter(i=>!!i&&i.startsWith("switch.")))}function Fr(n,t,e){let r=[],i=new Map;for(let l of Object.keys(n.entities??{})){let u=Yo(n,l);u&&i.set(u,[...i.get(u)??[],l])}let o=new Map(e.openings),s=new Map(e.furniture),a=Ue(t,e);for(let l of t.floors)for(let u of l.rooms){if(u.points.length<3)continue;let c=new Set(u.area_id?i.get(u.area_id)??[]:[]);for(let f of l.placements)H([f.x,f.z],u.points)&&c.add(f.entity_id);for(let f of l.furniture){let m=s.get(f.id);m?.entity&&H([f.x,f.z],u.points)&&c.add(m.entity)}let p=[];for(let f of l.openings){if(f.room_id!==u.id)continue;let m=o.get(f.id),y=m?[m.contact,m.tilt,m.contact2,m.tilt2].filter(_=>!!_):[];for(let _ of y)c.add(_);y.length&&f.type!=="door"&&f.type!=="garage"&&p.push(y)}let d=[...c].filter(f=>!!n.states[f]),g=f=>n.states[f]?.attributes.device_class;r.push({floorId:l.id,roomId:u.id,name:u.name,lights:d.filter(f=>Be(f)==="light"||a.has(f)),windows:p,climates:d.filter(f=>Be(f)==="climate"),temps:d.filter(f=>Be(f)==="sensor"&&g(f)==="temperature"),all:d})}return r}function Dr(n){let t=new Map;for(let e of n)for(let r of e.all)t.has(r)||t.set(r,e);return t}var Ke=36e5;function bt(n,t,e){let r=n.map(([o,s])=>[Math.max(o,t),Math.min(s,e)]).filter(([o,s])=>s>o);r.sort((o,s)=>o[0]-s[0]);let i=[];for(let o of r){let s=i[i.length-1];s&&o[0]<=s[1]?s[1]=Math.max(s[1],o[1]):i.push([o[0],o[1]])}return i}var Qt=n=>n.reduce((t,[e,r])=>t+(r-e),0);function Xo(n,t,e){let r=[],i=null;for(let o=0;o<n.times.length;o++){let s=t(n.values[n.vals[o]]);s&&i===null&&(i=n.times[o]),!s&&i!==null&&(r.push([i,n.times[o]]),i=null)}return i!==null&&e>i&&r.push([i,e]),r}function Wr(n,t,e,r,i=2*Ke){let o=bt(t.flatMap(l=>{let u=n.tracks.get(l);return u?et(u,Y,n.end):[]}),e,r);if(!t.some(l=>n.tracks.has(l)))return[];let s=[],a=e;for(let[l,u]of o)l-a>=i&&s.push([a,l]),a=Math.max(a,u);return r-a>=i&&s.push([a,r]),s}function Vr(n){for(let t=n.length-1;t>=0;t--){let[e,r]=n[t],i=0;for(let o=e;o<r;o+=6e5){let s=tt(o);s>=7&&s<22&&(i+=Math.min(6e5,r-o))}if(i>=Ke)return[e,r]}return null}var zr=["alarm","door","window","window_open","light_on","motion","appliance"];function Br(n){let{timeline:t,roles:e,events:r,from:i,to:o}=n,s=[],a=new Map,l=(c,p,d)=>{let g=`${c}:${p}`,f=a.get(g);if(f)f.count++,f.t=Math.min(f.t,d);else{let m={kind:c,entity:p,t:d,count:1,ms:0};a.set(g,m),s.push(m)}};for(let c of r)c.t<i||c.t>o||(Dt.has(c.kind)||c.kind==="rain"?s.push({kind:"alarm",entity:c.entity,t:c.t,count:1,ms:0,event:c.kind}):c.kind==="door"||c.kind==="garage"||c.kind==="lock"?l("door",c.entity,c.t):c.kind==="window"?l("window",c.entity,c.t):(c.kind==="washer"||c.kind==="robot_done")&&s.push({kind:"appliance",entity:c.entity,t:c.t,count:1,ms:0,event:c.kind}));for(let c of n.motion){let p=t.tracks.get(c);if(p){for(let d of gt(p))d.from!==null&&d.t>=i&&d.t<=o&&d.to==="on"&&d.from!=="on"&&!ft.has(d.from)&&l("motion",c,d.t);if(p.dropped)for(let d of p.dropped)d>=i&&d<=o&&l("motion",c,d)}}let u=(c,p,d,g)=>{let f=bt(d,i,o),m=Qt(f);(m>=g||f.length&&f[f.length-1][1]>=o&&m>=6e4)&&s.push({kind:c,entity:p,t:f[0][0],count:f.length,ms:m})};for(let c of n.lights){let p=t.tracks.get(c);p&&u("light_on",c,et(p,Zo,t.end),15*6e4)}for(let[c,p]of e){if(p!=="window"&&p!=="window_more")continue;let d=t.tracks.get(c);d&&u("window_open",c,et(d,Y,t.end),30*6e4)}return s.sort((c,p)=>zr.indexOf(c.kind)-zr.indexOf(p.kind)||(c.kind==="light_on"||c.kind==="window_open"?p.ms-c.ms:c.t-p.t))}var Zo=new Set(["on"]);function Jo(n,t,e,r){let i=1/0,o=-1/0,s=n.series.get(t);if(s)for(let a=0;a<s.mean.length;a++){let l=s.start+(a+.5)*s.step,u=s.mean[a];l<e||l>r||Number.isNaN(u)||(i=Math.min(i,u),o=Math.max(o,u))}else{let a=n.tracks.get(t);if(a)for(let l=Math.max(0,R(a.times,e));l<a.times.length&&a.times[l]<=r;l++){let u=Number(a.values[a.vals[l]].s);Number.isFinite(u)&&(i=Math.min(i,u),o=Math.max(o,u))}}return Number.isFinite(i)?[i,o]:null}function Ur(n,t,e,r,i=null){let o=Math.min(r,n.end),s=[],a=(l,u)=>l.flatMap(c=>{let p=n.tracks.get(c);return p?Xo(p,u,n.end):[]});for(let l of t){let u=Qt(bt(a(l.lights,f=>f.s==="on"),e,o)),c=Qt(bt(a(l.windows.flat(),f=>Y.has(f.s)),e,o)),p=Qt(bt(a(l.climates,f=>f.a?.hvac_action==="heating"),e,o)),d=null,g=null;for(let f of l.temps){let m=Jo(n,f,e,o);m&&(d=d===null?m[0]:Math.min(d,m[0]),g=g===null?m[1]:Math.max(g,m[1]))}(u||c||p||d!==null)&&s.push({roomId:l.roomId,name:l.name,lightMs:u,windowMs:c,heatMs:p,tMin:d,tMax:g})}return{from:e,to:r,rooms:s,energy:i}}function Qo(n,t,e){let r=n.series.get(t);if(r){let s=G(r,e);return Number.isFinite(s)?String(s):null}let i=n.tracks.get(t);if(!i)return null;let o=R(i.times,e);return o<0?null:i.values[i.vals[o]].s}function Kr(n,t,e,r,i,o){let s={};for(let a of i){let l=Qo(n,a,o);l!==null&&(s[a]={entity_id:a,state:l,attributes:t[a]?.attributes??{}})}return mn({states:s},e,[],r)}function jr(n,t){let e=n.energy;return[...new Set([e.grid,e.solar,e.battery,e.battery_soc,e.consumption,...(e.systems??[]).flatMap(r=>[r.grid,r.solar,r.battery,r.battery_soc]),t.grid,t.gridExport,...t.solar,...t.battery,...t.charge,...t.soc].filter(r=>!!r))]}function Gr(n,t,e,r=3e5){let i=0,o=0,s=0,a=0,l=!1,u=r/Ke/1e3;for(let c=t+r/2;c<e;c+=r){let p=n(c);p.solar===null&&p.grid===null&&p.consumption===null||(l=!0,i+=Math.max(0,p.solar??0)*u,o+=Math.max(0,p.grid??0)*u,s+=Math.max(0,-(p.grid??0))*u,a+=Math.max(0,p.consumption??0)*u)}return l?{pv:i,imp:o,exp:s,use:a,self:a>0?Math.min(1,Math.max(0,1-o/a)):null}:null}var C=24*36e5,je=150,Ge=250,ts=10*1024*1024,es=6e4,ns=6e4,qr=1e4;function z(n,t){try{return t!==void 0&&wr(`fp3d-tt-${n}`,t),localStorage.getItem(`fp3d-tt-${n}`)}catch{return null}}var qe=class{hass=null;replay;state="loading";error=null;progress=0;playback=null;timeline=null;events=[];allEvents=[];names=new Map;gaps=[];nights=[];rooms=[];roomOf=new Map;opts;end;range;loadingDay=null;full=!1;version=0;follow=z("follow")==="1";stopImportant=z("stop")!=="0";lastClosed;t;live;startStates;replayer=null;roles=new Map;weather=null;devices=null;energyIds=[];requested=[];cars=[];liveLog=null;quality;low;timer;last=0;followAt=0;eventsAt=0;flushedAt=0;derivePending=!1;gapsTo=0;wanted=null;needFrom=null;olderRunning=!1;disposed=!1;daySummaries=new Map;listeners=new Set;onVisible=()=>{document.hidden||!this.playback?.playing||(this.last=performance.now(),this.schedule())};constructor(t){this.opts=t,this.live=t.live,this.startStates=t.live.states,this.quality=t.quality,this.low=t.spec.low,this.t=t.t,globalThis.window?.addEventListener?.(Pe,this.onPrefs),Se(ke(t.live)),this.end=Date.now(),this.range=t.range==="7d"?"7d":"24h";let e=Number(z("closed"));this.lastClosed=Number.isFinite(e)&&e>0&&e<this.end?e:null;let r=this;this.replay={t:this.end,seek:0,pulses:[],focus:null,focusSeq:0,rows:(i,o,s)=>r.replayer?.rows(i,o,s)??{},listen:i=>r.listen(i),stats:(i,o,s)=>r.timeline?ir(r.timeline,i,o,s):{},robotRooms:(i,o)=>r.timeline?Lr(r.timeline.tracks.get(i),o?r.timeline.tracks.get(o):void 0,r.replay.t):[],setQuality:(i,o)=>r.setQuality(i,o)},document.addEventListener("visibilitychange",this.onVisible),this.load()}listen(t){return this.listeners.add(t),()=>this.listeners.delete(t)}notify(){for(let t of this.listeners)t()}get playing(){return!!this.playback?.playing}get maxDays(){return(this.quality==="low"||this.low)&&this.opts.range!=="7d"?2:7}get start(){return this.end-(this.range==="7d"?this.maxDays:1)*C}get recorderStart(){let t=this.timeline?.keepDays;return typeof t=="number"&&t>0?this.end-t*C:null}get atNow(){let t=this.playback;return!!t&&!t.playing&&t.t>=t.end-1e3&&Date.now()-t.end<12e4}get location(){let t=this.live.config;return typeof t?.latitude=="number"&&typeof t?.longitude=="number"?{lat:t.latitude,lon:t.longitude}:null}get energy(){return!!this.opts.spec.energy&&this.energyIds.length>0}async fetchWindow(t,e,r){let i=Ie(this.live,this.opts.building,this.opts.spec),o=Math.max(1,Math.ceil(i.entities.length/je),Math.ceil(i.stats.length/Ge)),s=[];for(let a=0;a<o;a++){let l=i.entities.slice(a*je,(a+1)*je),u=i.stats.slice(a*Ge,(a+1)*Ge),c={type:"home_3d/timetravel/history",start_time:t/1e3,end_time:e/1e3,entity_ids:l,statistic_ids:u},p=i.cars.filter(d=>l.includes(d));if(p.length&&(c.car_trackers=p),s.push(await this.live.callWS(c)),this.disposed)return null;r?.((a+1)/o)}return qn(s)}async load(){this.state="loading",this.error=null,this.progress=0,this.notify();let{building:t,spec:e}=this.opts,r=this.live,i=Ie(r,t,e),o;try{o=await this.fetchWindow(this.end-C,this.end,u=>{this.progress=u,this.notify()})}catch(u){if(this.disposed)return;let c=u;this.state="error",this.error=c?.code??c?.message??String(u),this.notify();return}if(!o)return;let s=t.presence.flatMap(u=>[u.sensor]).filter(u=>!!u);this.requested=[...i.entities,...i.stats,...i.overflow,...i.hidden,...s],this.cars=i.cars;let a=new Map(e.furniture);this.devices=e.energy?oe(t,u=>a.get(u.id)?.power??null):null,this.energyIds=this.devices?jr(t,this.devices):[],this.rooms=Fr(r,t,e),this.roomOf=Dr(this.rooms);for(let[u,c]of Le(r,t,e))this.names.set(u,c.name||this.t(`furn_${c.type}`));this.setTimeline(o);let l=typeof this.opts.at=="number"?this.opts.at:Kt(this.opts.at??null,this.end);this.playback=new Bt(o.start,this.end,l??this.end-36e5,this.opts.speed??void 0,this.range==="7d"?Re:Ut),this.liveLog=new Gt([...i.entities,...i.stats,...i.overflow],this.startStates,this.end),this.liveLog.record(this.live.states,Date.now()),this.flushedAt=Date.now(),this.state="ready",this.apply(!0),this.range==="7d"&&this.loadOlder()}setTimeline(t){let{building:e,spec:r}=this.opts,i=this.live,o=new Set([...t.tracks.keys(),...t.series.keys()]);this.roles=Pr(i,e,r,o),Zn(t)>Qn&&tr(t,this.motion()),this.timeline=t,this.version++,this.daySummaries.clear(),this.replayer=new Jt(t,{requested:this.requested,location:this.location,states:this.startStates,allowed:this.cars}),this.weather??=[e.settings.weather_entity,...Object.keys(i.states).filter(s=>s.startsWith("weather."))].find(s=>!!s&&o.has(s))??null,this.findEvents(),this.gaps=we(t),this.gapsTo=t.end,this.updateNights()}findEvents(){let t=this.timeline;if(!t)return;let{building:e,spec:r}=this.opts,i=this.devices,o=i&&r.energy?{solar:e.energy.solar?[e.energy.solar]:i.solar,soc:e.energy.battery_soc?[e.energy.battery_soc]:i.soc,sunDown:l=>this.sunDown(l)}:null,s=e.settings.outage_entity,a=s&&this.live.states[s]?{id:s,attributes:this.live.states[s].attributes}:null;this.allEvents=lr({timeline:t,roles:this.roles,weather:this.weather,energy:o,outage:a}),this.events=this.allEvents.filter(l=>!ar.has(l.kind))}sunDown(t){let e=this.location;if(e)return ze(e.lat,e.lon,t);let r=this.timeline?.tracks.get("sun.sun"),i=r?R(r.times,t):-1;return!!r&&i>=0&&r.values[r.vals[i]].s==="below_horizon"}shownEvents(t=!1){let e=this.playback,r=t?this.allEvents:this.events;return e?hr(r,Math.max(e.start,this.start),this.end):r}motion(){return[...this.roles].filter(([,t])=>t==="motion"||t==="camera").map(([t])=>t)}updateNights(){let t=this.location;this.nights=t?Cr(t.lat,t.lon,this.start,this.end):this.sunNights()}async loadOlder(){if(!this.olderRunning){this.olderRunning=!0;try{for(;!this.disposed&&this.timeline&&!this.full;){let t=this.timeline.start,e=Math.min(this.range==="7d"?this.start:1/0,this.needFrom??1/0);if(t<=e+6e4)break;let r=this.recorderStart;if(r!==null&&t<=r||this.timeline.oldest!==null&&this.timeline.oldest>this.timeline.start)break;this.loadingDay=t-C,this.notify();let i;try{i=await this.fetchWindow(t-C,t)}catch(l){console.warn("Home 3D: time travel could not load an older day",l);break}if(!i||this.disposed||!this.timeline)return;let o=Xn(i,this.timeline);this.setTimeline(o),Jn(o)>ts&&(this.full=!0);let s=this.playback;if(!s)continue;s.setRange(Math.max(o.start,this.start),this.end);let a=!1;this.wanted!==null&&this.wanted>=s.start&&(s.seek(this.wanted),this.wanted=null,a=!0),this.apply(!0,a)}}finally{this.olderRunning=!1,this.disposed||(this.loadingDay=null,this.notify())}}}setRange(t){let e=this.playback;if(t===this.range||!e||!this.timeline)return;this.range=t;let r=e.t;e.setRange(Math.max(this.timeline.start,this.start),this.end,t==="7d"?Re:Ut),this.updateNights(),e.t!==r?this.apply(!0):this.notify(),t==="7d"&&this.loadOlder()}sunNights(){let t=this.timeline?.tracks.get("sun.sun");if(!t)return[];let e=[],r=null;for(let i=0;i<t.times.length;i++){let o=t.values[t.vals[i]].s==="below_horizon";o&&r===null&&(r=t.times[i]),!o&&r!==null&&(e.push([r,t.times[i]]),r=null)}return r!==null&&e.push([r,this.end]),e}apply(t,e=t){let r=this.playback;if(!r||!this.replayer||this.disposed)return;this.replay.t=r.t,e&&this.replay.seek++;let i=this.replayer.hassAt(this.live,r.t,t);this.replay.pulses=this.replayer.pulses,(i!==this.hass||t)&&(this.hass=i,this.opts.onChange()),this.notify()}setLive(t){this.live=t,Se(ke(t));let e=Date.now();this.liveLog?.record(t.states,e);let r=this.playback,i=!1;if(this.state==="ready"&&r&&this.liveLog&&(this.liveLog.pending&&e-this.flushedAt>=ns||this.derivePending&&e-this.eventsAt>qr)){let o=!r.playing&&r.t>=r.end-1e3;this.edge(e),o&&r.seek(r.end),this.replay.t=r.t,i=!0}this.replayer&&r&&(this.hass=this.replayer.hassAt(t,r.t)),i&&this.notify()}setQuality(t,e){let r=this.maxDays;this.quality=t,this.low=e;let i=this.playback;if(r===this.maxDays||!i||!this.timeline)return;let o=this.end-this.maxDays*C,s=this.timeline.start<o-6e4;if(s)this.setTimeline(rr(this.timeline,o)),this.full=!1,this.needFrom!==null&&this.needFrom<o&&(this.needFrom=null),this.wanted!==null&&this.wanted<o&&(this.wanted=null);else if(this.range!=="7d")return;let a=i.t;i.setRange(Math.max(this.timeline.start,this.start),this.end),this.updateNights(),s||i.t!==a?this.apply(!0,i.t!==a):this.notify(),this.loadOlder()}play(){let t=this.playback;if(!t)return;let e=t.t>=t.end;t.play(),e&&this.apply(!0),this.last=performance.now(),this.schedule(),this.notify()}pause(){this.playback?.pause(),clearTimeout(this.timer),this.timer=void 0,this.derivePending&&this.derive(Date.now()),this.notify()}toggle(){this.playback?.playing?this.pause():this.play()}seek(t,e=!1){this.playback&&(e&&this.pause(),this.wanted=null,this.playback.seek(t),this.last=performance.now(),this.apply(!0))}step(t){let e=this.playback;if(!e)return;let r=gr(this.shownEvents(),e.t,t);this.seek(r?r.t:t>0?e.end:e.start,!0)}goTo(t){this.seek(t.t,!0),this.focusOn(t.entity)}focusOn(t){this.replay.focus=t,this.replay.focusSeq++,this.notify()}yesterday(){let t=this.playback;if(!t)return;let e=t.t-C;e<t.start&&this.range==="24h"&&this.setRange("7d"),this.seek(Math.max(e,t.start),!0),e<t.start&&this.olderRunning&&(this.wanted=e)}setFollow(t){this.follow=t,z("follow",t?"1":"0"),this.notify()}setStopImportant(t){this.stopImportant=t,z("stop",t?"1":"0"),this.notify()}nextSpeed(){this.playback?.nextSpeed(),this.notify()}awayOffer(){let t=this.timeline;return t?Vr(Wr(t,this.motion(),t.start,this.end)):null}away(t,e){let r=this.timeline;if(!r)return[];let i=Ue(this.opts.building,this.opts.spec);return Br({timeline:r,roles:this.roles,events:this.allEvents,lights:[...r.tracks.keys()].filter(o=>o.startsWith("light.")||i.has(o)),motion:this.motion(),from:t,to:e})}ensureLoaded(t){let e=this.timeline;!e||e.start<=t+6e4||this.needFrom!==null&&this.needFrom<=t||t<this.end-this.maxDays*C-C||(this.needFrom=t,this.loadOlder())}daySummary(t){let e=this.timeline;if(!e||t+C<=e.start||t>e.end)return null;let r=`${t}|${this.version}`,i=this.daySummaries.get(r);if(!i){let o=It(t),s=Math.max(t,e.start),a=Math.min(o,e.end),l=this.devices,u=this.energy&&l?Gr(c=>Kr(e,this.live.states,this.opts.building,l,this.energyIds,c),s,a):null;i=Ur(e,this.rooms,s,a,u),this.daySummaries.set(r,i)}return i}schedule(){clearTimeout(this.timer),this.timer=void 0;let t=this.playback;!t?.playing||this.disposed||document.hidden||(this.timer=setTimeout(()=>{this.timer=void 0;let e=performance.now(),r=Math.min(2e3,e-this.last);this.last=e;let i=t.t;if(t.end-t.t<=es+r*t.speed&&this.edge(),t.advance(r)){let o=this.stopImportant&&t.speed>=900?$e(this.allEvents,i,t.t,s=>Dt.has(s.kind)):null;if(o){t.seek(o.t),t.pause(),this.apply(!0),this.focusOn(o.entity);return}if(this.apply(!1),this.follow&&e-this.followAt>2500){let s=$e(this.events,i,t.t,()=>!0);s&&(this.followAt=e,this.focusOn(s.entity))}}t.playing?this.schedule():(this.derivePending&&this.derive(Date.now()),this.notify())},fr(this.quality,this.low)))}edge(t=Date.now()){let e=this.playback,r=this.timeline;if(!e||!r||!this.liveLog||t-this.end<1e3&&!this.liveLog.pending&&!this.derivePending)return;let{added:i,created:o}=this.liveLog.flush(r,t);this.flushedAt=t,this.end=t,e.setRange(Math.max(r.start,this.start),t),o&&this.replayer?.refresh(),(i||o)&&(this.derivePending=!0),this.derivePending&&(!e.playing||t-this.eventsAt>qr)&&this.derive(t)}derive(t){let e=this.timeline;if(!e)return;this.derivePending=!1,this.eventsAt=t,this.findEvents();let r=Math.max(e.start,this.gapsTo-30*6e4),i=this.gaps.filter(([a])=>a<r).map(([a,l])=>[a,Math.min(l,r)]),o=we(e,void 0,void 0,void 0,r),s=i[i.length-1];s&&o.length&&s[1]>=r&&o[0][0]<=r&&(s[1]=o.shift()[1]),this.gaps=[...i,...o],this.gapsTo=e.end,this.updateNights(),this.version++,this.daySummaries.clear()}exit(){this.opts.onExit()}onPrefs=()=>{this.follow=z("follow")==="1",this.stopImportant=z("stop")!=="0",this.notify()};dispose(){globalThis.window?.removeEventListener?.(Pe,this.onPrefs),!this.disposed&&this.state==="ready"&&z("closed",String(Date.now())),this.disposed=!0,clearTimeout(this.timer),this.timer=void 0,this.listeners.clear(),this.liveLog=null,document.removeEventListener("visibilitychange",this.onVisible)}};function lc(n){return new qe(n)}export{ts as MAX_BYTES,qe as Session,lc as startTimeTravel};
