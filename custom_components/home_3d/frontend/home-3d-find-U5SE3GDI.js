import"./home-3d-chunk-TOAG4XCJ.js";import"./home-3d-chunk-PPNEJT5R.js";import"./home-3d-chunk-MEFWU5GI.js";import"./home-3d-chunk-24B7I4B2.js";import"./home-3d-chunk-MQFMAZAQ.js";import"./home-3d-chunk-ULQ3IXB2.js";import"./home-3d-chunk-FIFRZAHJ.js";import"./home-3d-chunk-LQVVQXLG.js";import"./home-3d-chunk-2W2MY5BM.js";import"./home-3d-chunk-KB32BLW5.js";import"./home-3d-chunk-Y54XFHE3.js";import"./home-3d-chunk-FKO2IK6B.js";import"./home-3d-chunk-73VKR6H4.js";import"./home-3d-chunk-JTLUJ3TH.js";import"./home-3d-chunk-3PTZ4OFY.js";import"./home-3d-chunk-3FJGLL7O.js";import"./home-3d-chunk-ZPTPFRTL.js";import"./home-3d-chunk-V2IAZSI2.js";import"./home-3d-chunk-ERHBLAK5.js";import"./home-3d-chunk-OMXH3Y3C.js";import"./home-3d-chunk-NBNWWHXC.js";import"./home-3d-chunk-NCZCUJXG.js";import"./home-3d-chunk-K75FAPVB.js";import{k as i}from"./home-3d-chunk-EDYH33FW.js";import"./home-3d-chunk-AHE7W2ZG.js";import"./home-3d-chunk-HQ3Z6H24.js";import"./home-3d-chunk-CBX73LVT.js";import"./home-3d-chunk-LPYIZ4CH.js";import"./home-3d-chunk-FBLWWAAX.js";import"./home-3d-chunk-PAIGCGDT.js";import"./home-3d-chunk-SFOBGF6P.js";import{a as l}from"./home-3d-chunk-CABUS5EF.js";import{c as s}from"./home-3d-chunk-IGL2SD7H.js";import{b as n,c as a,f as d,h as p}from"./home-3d-chunk-OMYN6QOW.js";import"./home-3d-chunk-CPGQCJL5.js";var o=class extends p{static properties={hass:{attribute:!1},building:{attribute:!1},plain:{attribute:!1},_q:{state:!0}};constructor(){super(),this.plain=!1,this._q=""}firstUpdated(){this.renderRoot.querySelector("input")?.focus()}close(){this.dispatchEvent(new CustomEvent("find-close",{bubbles:!0,composed:!0}))}pick(t){this.dispatchEvent(new CustomEvent("find-pick",{detail:t,bubbles:!0,composed:!0}))}render(){let t=this.hass,r=this.building;return!t||!r?d:a`<input
        type="search"
        aria-label=${i(t,"find")}
        placeholder=${i(t,"find_placeholder")}
        .value=${this._q}
        @input=${e=>this._q=e.target.value}
        @keydown=${e=>{e.key==="Escape"?this.close():this.renderRoot.querySelector("fp3d-results")?.key(e)}}
      />
      <button class="close" aria-label=${i(t,"close")} @click=${()=>this.close()}>✕</button>
      <div class="list" ?hidden=${!this._q.trim()}>
        <fp3d-results
          .hass=${t}
          .building=${r}
          .q=${this._q}
          .plain=${this.plain}
          @answer-room=${e=>this.pick({kind:"room",name:"",where:"",floorId:e.detail.floorId,roomId:e.detail.roomId,entity:null,icon:null,x:0,z:0,y:0})}
          @answer-item=${e=>this.pick(e.detail)}
        ></fp3d-results>
      </div>`}static styles=n`${l} :host{display:flex;flex-direction:column-reverse;gap:6px;z-index:3;position:absolute;left:12px;bottom:calc(10px + var(--fp3d-bottom-inset,0px));width:min(420px,calc(100% - 24px))}input{box-sizing:border-box;width:100%;height:42px;padding:0 42px 0 14px;border:1px solid var(--fp3d-line);border-radius:14px;background:var(--fp3d-chrome);color:var(--fp3d-text);font:inherit;font-size:15px;box-shadow:var(--fp3d-shadow);backdrop-filter:blur(8px)}input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;display:none}.close{position:absolute;right:6px;bottom:6px;width:30px;height:30px;border:0;border-radius:10px;background:none;color:var(--fp3d-muted);cursor:pointer}.list{max-height:min(60vh,520px);overflow-y:auto;overscroll-behavior:contain;padding:8px;border-radius:20px;background:var(--fp3d-chrome-solid,var(--fp3d-chrome));box-shadow:var(--fp3d-shadow)}.list[hidden]{display:none}@media (pointer:coarse){input{height:44px}.close{width:44px;height:44px;right:0;bottom:0}}`};s("fp3d-find",o);export{o as Fp3dFind};
