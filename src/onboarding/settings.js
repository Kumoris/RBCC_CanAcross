import { optionLabel } from './optionLabels.js';

export function openSettings(root, onFinish) {
const s={page:'setup',index:0,active:'',initialized:false,done:{},branches:[],faith:[],otherFaith:'',cert:[],avoid:[],porkDetails:[],seaDetails:[],other:'',otherSelected:false,allergy:{},allergyUncertain:false,custom:'',customSelected:false,veg:'',vegAvoid:[],vegExtra:[],taste:[],familiar:[],customFamiliar:'',flavor:[],city:'',search:''};
const names={diet:'Dietary and religious requirements',allergy:'Food allergies',veg:'Vegetarian preferences',taste:'Taste preferences'};
let allergens=['花生','树坚果','牛奶','鸡蛋','鱼','虾蟹等甲壳类','贝类等软体动物','大豆','小麦 / 麸质','芝麻'];
let faithOptions=['伊斯兰教','犹太教','印度教','佛教','基督教','耆那教','道教','其他信仰','无宗教信仰','不愿透露'];
let ruleMenus={伊斯兰教:['餐厅须有清真认证','不吃猪肉','不含酒精或料酒','不吃海鲜或部分水产'],犹太教:['餐厅须有犹太洁食认证','不吃猪肉','不吃海鲜或部分水产','肉类与乳制品分开'],印度教:['不吃牛肉','吃素','不吃蛋','不含酒精或料酒'],佛教:['吃素','不吃葱蒜等五辛','不含酒精或料酒'],基督教:['不吃畜肉和禽肉','不含酒精或料酒','吃素'],耆那教:['吃素','不吃根茎类蔬菜','不吃葱蒜等五辛','不吃蛋'],道教:['吃素','不吃牛肉','不吃葱蒜等五辛','不含酒精或料酒']};
let allRules=['餐厅须有清真认证','餐厅须有犹太洁食认证','不吃猪肉','不吃牛肉','不吃海鲜或部分水产','不含酒精或料酒','肉类与乳制品分开','吃素','不吃畜肉和禽肉','不吃蛋','不吃葱蒜等五辛','不吃根茎类蔬菜'];

const familiarDishes=['越南卷粉 · Bánh cuốn','日式煎饺 · Gyoza','印度咖喱角 · Samosa','意式馄饨 · Ravioli'];

const storageKey='beyond-menu.user.settings.v1';
const savedFields=['done','branches','faith','otherFaith','cert','avoid','porkDetails','seaDetails','other','otherSelected','allergy','allergyUncertain','custom','customSelected','veg','vegAvoid','vegExtra','taste','familiar','customFamiliar','flavor','city','search'];
const certificationRules=['餐厅须有清真认证','餐厅须有犹太洁食认证'];
const sectionGlyphs={diet:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z M8 12l3 3 5-6',allergy:'M10 4Q12 1 14 4L22 18Q23 21 20 21H4Q1 21 2 18ZM12 9v5m0 3v.2',veg:'M20 3C16 6 6 2 4 12S21 25 20 3ZM3 22l11-11',taste:'M3 11h18q-1 9-9 9t-9-9Zm5 10h8M9 8l9-6M14 8l8-4'};
const sectionIcon=key=>`<svg class="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${sectionGlyphs[key]}"/></svg>`;




function syncBranches() {
  if (!s.faith.length) {
    s.cert = [];
    s.avoid = [];
    s.porkDetails = [];
    s.seaDetails = [];
    s.other = '';
    s.otherSelected = false;
  }
  if (s.veg !== '自定义') s.vegAvoid = [];
  if (!s.veg || s.veg === '非素食') s.vegExtra = [];
  if (!s.taste.includes('熟悉的菜')) {
    s.familiar = [];
    s.customFamiliar = '';
  }
  if (!s.taste.includes('直接选口感/味道')) s.flavor = [];
  const answered = {
    diet: s.faith.some(value => value !== '其他信仰' || s.otherFaith.trim()),
    allergy: s.allergyUncertain || Object.values(s.allergy).some(value => value === 1),
    veg: Boolean(s.veg),
    taste: s.taste.length > 0,
  };
  for (const key of Object.keys(answered)) {
    if (!answered[key]) delete s.done[key];
  }
  s.branches = Object.keys(answered).filter(key => answered[key]);
}
function saveSettings(){syncBranches();try{localStorage.setItem(storageKey,JSON.stringify({version:1,initialized:s.initialized,settings:Object.fromEntries(savedFields.map(key=>[key,s[key]]))}));}catch{/* Storage may be unavailable in private browsing. */}}
function restoreSettings(){try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved?.version!==1||!saved.settings||typeof saved.settings!=='object')return;for(const key of savedFields){const value=saved.settings[key];if(Array.isArray(s[key])&&Array.isArray(value))s[key]=value;if(typeof s[key]==='string'&&typeof value==='string')s[key]=value;if(typeof s[key]==='boolean'&&typeof value==='boolean')s[key]=value;if(s[key]&&typeof s[key]==='object'&&!Array.isArray(s[key])&&value&&typeof value==='object'&&!Array.isArray(value))s[key]=value;}for(const old of s.cert){const current=old==='清真认证'?'餐厅须有清真认证':old==='Kosher 认证'?'餐厅须有犹太洁食认证':'';if(current&&!s.avoid.includes(current))s.avoid.push(current);}for(const key of Object.keys(s.allergy))if(s.allergy[key]===2){s.allergyUncertain=true;delete s.allergy[key];}s.cert=[];s.initialized=saved.initialized===true;s.page=s.initialized?'home':'setup';}catch{/* Invalid or unavailable storage starts onboarding. */}}
function profilePayload(){return {certifications:s.avoid.filter(x=>certificationRules.includes(x)),restrictions:[...s.avoid],porkDetails:[...s.porkDetails],seaDetails:[...s.seaDetails],allergens:Object.entries(s.allergy).filter(([,status])=>status===1).map(([name])=>({name,status:'confirmed'})),allergensUnknown:s.allergyUncertain,vegetarian:s.veg,vegAvoid:[...s.vegAvoid],customRestrictions:s.other.trim()?[s.other.trim()]:[],taste:{familiar:s.familiar.map(name=>name==='其他熟悉食物'?s.customFamiliar:name),flavors:[...s.flavor]}};}



const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const on=(key,x)=>s[key].includes(x);
const toggle=(key,x)=>s[key]=on(key,x)?s[key].filter(v=>v!==x):[...s[key],x];
function steps(){const start={type:'start',title:'What do you like to eat?'};if(!s.active)return [start];const groups={
diet:[{type:'faith',title:'Which faiths would you like us to consider?'},...(s.faith.length ? [{type:'avoid',title:'Which dietary requirements apply to you?'},...(on('avoid','不吃猪肉')?[{type:'pork',title:'Which pork-derived ingredients do you avoid?'}]:[]),...(on('avoid','不吃海鲜或部分水产')?[{type:'sea',title:'Which seafood do you avoid?'}]:[]),{type:'other',title:'Any other dietary requirements?'}] : [])],
allergy:[{type:'allergy',title:'Which foods are you allergic to?'}],
veg:[{type:'veg',title:'Which diet do you follow?'},...(s.veg&&s.veg!=='非素食'?[{type:'vegExtra',title:'Any additional requirements?'}]:[])],
taste:[{type:'taste',title:'How would you like to choose dishes?'},...(on('taste','熟悉的菜')?[{type:'familiar',title:'Which familiar dishes do you enjoy?'}]:[]),...(on('taste','直接选口感/味道')?[{type:'flavor',title:'Which flavors and textures do you enjoy?'}]:[])]};return [start,...groups[s.active]];}
function choice(key,x,desc=''){let active=on(key,x);return `<button class="pick ${active?'chosen':''}" data-toggle="${key}" data-value="${e(x)}" aria-pressed="${active}"><span><strong>${e(optionLabel(desc||x))}</strong>${key==='branches'?`<small>${x==='taste'?'Used to rank recommendations':'Dietary requirement'}</small>`:''}</span><b>${active?'✓':'+'}</b></button>`;}
function one(key,x){let active=s[key]===x;return `<button class="pick ${active?'chosen':''}" data-one="${key}" data-value="${e(x)}" aria-pressed="${active}"><strong>${e(optionLabel(x))}</strong><b>${active?'✓':'+'}</b></button>`;}
function allergy(x){let active=s.allergy[x]===1;return `<button class="pick ${active?'chosen':''}" data-allergy="${e(x)}" aria-pressed="${active}"><strong>${e(optionLabel(x))}</strong><b>${active?'✓':'+'}</b></button>`;}
function customNames(){return s.custom.split(/[,，、;；\n]/).map(x=>x.trim()).filter(Boolean);}
function customSelected(key){return key==='otherFaith'?on('faith','其他信仰'):key==='customFamiliar'?on('familiar','其他熟悉食物'):key==='custom'?s.customSelected:s.otherSelected;}
function customField(key,label,placeholder,multiline=false){const selected=customSelected(key);return `<div class="custom-card ${selected?'chosen':''}"><button type="button" class="custom-check" data-custom-toggle="${key}" aria-label="${e(optionLabel(label))}" aria-pressed="${selected}">${selected?'✓':''}</button>${multiline?`<textarea data-custom-input="${key}" aria-label="${e(optionLabel(label))}" placeholder="${placeholder}">${e(s[key])}</textarea>`:`<input data-custom-input="${key}" aria-label="${e(optionLabel(label))}" value="${e(s[key])}" placeholder="${placeholder}">`}</div>`;}
function sectionSummary(key){if(!s.done[key])return 'Choose preferences';if(s.done[key]==='skipped')return 'Skipped';if(key==='diet')return [...s.cert,...s.avoid,...s.porkDetails,...s.seaDetails].slice(0,2).map(optionLabel).join(', ')||s.faith.map(optionLabel).join(', ')||'Completed';if(key==='allergy')return Object.entries(s.allergy).filter(([,v])=>v).map(([x])=>x).slice(0,2).map(optionLabel).join(', ')||'Completed';if(key==='veg')return optionLabel(s.veg)||'Completed';return [...s.taste,...s.familiar].slice(0,2).map(optionLabel).join(', ')||'Completed';}
function sectionCard(key, title) {
  return `<button class="pick section-card ${s.done[key] ? 'completed' : ''}" data-section="${key}">
    ${sectionIcon(key)}
    <span><strong>${title}</strong><small>${e(sectionSummary(key))}</small></span>
  </button>`;
}
function fields(type,dish){switch(type){
case 'start':return `<div class="pick-grid">${Object.entries(names).map(([k,v])=>sectionCard(k,v)).join('')}</div><p class="hint">Choose a section. You can return here to edit your answers.</p>`;
case 'faith':return `<div class="pick-grid">${faithOptions.filter(x=>x!=='其他信仰').map(x=>choice('faith',x)).join('')}${customField('otherFaith','其他信仰','Enter another faith')}</div><p class="hint">Select all that apply. You can review the suggested requirements on the next screen.</p>`;
case 'avoid':{const suggested=[...new Set(s.faith.flatMap(x=>ruleMenus[x]||[]))];const ordered=[...suggested,...allRules.filter(x=>!suggested.includes(x))];return `<div class="pick-grid">${ordered.map(x=>choice('avoid',x)).join('')}</div><p class="hint">Review the suggested requirements and clear any that do not apply. Confirm certification with the restaurant.</p>`;}
case 'pork':return `<div class="pick-grid">${['猪油','猪骨汤','猪源明胶','全部猪来源成分','只避开猪肉本身','范围不确定，需再确认'].map(x=>choice('porkDetails',x)).join('')}</div>`;
case 'sea':return `<div class="pick-grid">${['鱼类','虾蟹等甲壳类','贝类及鱿鱼等软体动物','鱼露、蚝油、虾酱等调料','所有水产及其制品'].map(x=>choice('seaDetails',x)).join('')}</div>`;
case 'other':return `<label>Other requirements</label>${customField('other','Other requirements','For example, no cooking wine or lard',true)}<p class="hint">Your note will be saved as written.</p>`;
case 'allergy':return `<p class="field-intro">Select all that apply.</p><div class="pick-grid">${allergens.map(allergy).join('')}${customField('custom','Other allergens','Other allergens, e.g. mango, buckwheat')}<div class="custom-list">${customNames().map(allergy).join('')}</div><button class="pick ${s.allergyUncertain?'chosen':''}" data-allergy-uncertain aria-pressed="${s.allergyUncertain}"><strong>Not sure yet</strong><b>${s.allergyUncertain?'✓':'+'}</b></button></div>`;
case 'veg':return `<div class="pick-grid">${['非素食','纯素','蛋奶素','蛋素','奶素','自定义'].map(x=>one('veg',x)).join('')}</div>${s.veg==='自定义'?`<h3>Ingredients to avoid</h3><div class="pick-grid">${['畜肉与禽肉','鱼类','虾蟹、贝类等','鸡蛋','奶制品','蜂蜜','动物油脂','肉汤','鱼露、蚝油等'].map(x=>choice('vegAvoid',x)).join('')}</div>`:''}`;
case 'vegExtra':return `<div class="pick-grid">${['必须是全素食餐厅','必须是纯素餐厅','避开葱蒜等五辛'].map(x=>choice('vegExtra',x)).join('')}</div>`;
case 'taste':return `<div class="pick-grid">${['熟悉的菜','直接选口感/味道','尝鲜'].map(x=>choice('taste',x)).join('')}</div><p class="hint">Select all that apply. Your choices help rank recommendations.</p>`;
case 'familiar':return `<div class="pick-grid">${familiarDishes.map(x=>choice('familiar',x)).join('')}${customField('customFamiliar','其他熟悉食物','Enter another familiar dish')}</div><p class="hint">Select all that apply.</p>`;
case 'flavor':return `<div class="pick-grid">${['清淡','鲜香','微甜','酸爽','香辣','不辣','软滑','弹牙','酥脆','爽脆'].map(x=>choice('flavor',x)).join('')}</div>`;
}}
function setup(){saveSettings();const all=steps(),step=all[Math.min(s.index,all.length-1)],atHub=s.index===0;const context=step.type==='familiar'?'Familiar dishes':step.type==='flavor'?'Flavors and textures':'';root.replaceChildren();root.insertAdjacentHTML('beforeend',`<div class="setup-shade"><section class="setup-window" role="dialog" aria-modal="true" aria-labelledby="step-title"><div class="window-body">${context?`<span class="taste-context">${context}</span>`:''}<h1 id="step-title">${step.title}</h1>${atHub?'<p class="window-subtitle">Choose what matters to you, or go straight to the dishes.</p>':''}${fields(step.type,step.dish)}</div><footer><button data-back ${atHub?'disabled':''}>← ${s.index===1?'Back to overview':'Back'}</button><button class="next" data-next>${atHub?'Explore dishes':s.index===all.length-1?'Finish section':'Next'} <span>↗</span></button></footer></section></div>`);bindSetup();}
function bindAllergy(){root.querySelectorAll('[data-allergy]').forEach(el=>el.onclick=()=>{let x=el.dataset.allergy;s.allergy[x]=s.allergy[x]===1?0:1;setup();});root.querySelector('[data-allergy-uncertain]');const unknown=root.querySelector('[data-allergy-uncertain]');if(unknown)unknown.onclick=()=>{s.allergyUncertain=!s.allergyUncertain;setup();};}
function bindSetup(){
  root.querySelectorAll('[data-section]').forEach(el=>el.onclick=()=>{s.active=el.dataset.section;s.index=1;s.branches=[...new Set([...s.branches,s.active])];setup();});
  root.querySelectorAll('[data-toggle]').forEach(el=>el.onclick=()=>{const k=el.dataset.toggle,x=el.dataset.value;
    if(k==='faith'){const adding=!on('faith',x);if(['无宗教信仰','不愿透露'].includes(x))s.faith=adding?[x]:[];else{s.faith=s.faith.filter(v=>!['无宗教信仰','不愿透露'].includes(v));toggle('faith',x);if(adding)s.avoid=[...new Set([...s.avoid,...(ruleMenus[x]||[])])];}if(!on('faith','其他信仰'))s.otherFaith='';}
    else {toggle(k,x);if(k==='avoid'){if(x==='不吃猪肉'&&!on('avoid',x))s.porkDetails=[];if(x==='不吃海鲜或部分水产'&&!on('avoid',x))s.seaDetails=[];}}
    setup();
  });
  root.querySelectorAll('[data-one]').forEach(el=>el.onclick=()=>{const k=el.dataset.one;s[k]=s[k]===el.dataset.value?'':el.dataset.value;setup();});
  bindAllergy();
  root.querySelectorAll('[data-custom-toggle]').forEach(el=>el.onclick=()=>{const key=el.dataset.customToggle;if(customSelected(key)){if(key==='otherFaith')s.faith=s.faith.filter(x=>x!=='其他信仰');if(key==='customFamiliar')s.familiar=s.familiar.filter(x=>x!=='其他熟悉食物');if(key==='custom')for(const name of customNames())delete s.allergy[name];s[key]='';if(key==='custom')s.customSelected=false;if(key==='other')s.otherSelected=false;}else{if(key==='otherFaith')s.faith.push('其他信仰');if(key==='customFamiliar')s.familiar.push('其他熟悉食物');if(key==='custom')s.customSelected=true;if(key==='other')s.otherSelected=true;}setup();if(customSelected(key))root.querySelector(`[data-custom-input="${key}"]`)?.focus();});
  root.querySelectorAll('[data-custom-input]').forEach(el=>el.addEventListener('input',ev=>{const key=el.dataset.customInput;const before=key==='custom'?customNames():[];s[key]=ev.target.value;const active=!!s[key].trim();if(key==='otherFaith')s.faith=active?[...new Set([...s.faith,'其他信仰'])]:s.faith.filter(x=>x!=='其他信仰');if(key==='customFamiliar')s.familiar=active?[...new Set([...s.familiar,'其他熟悉食物'])]:s.familiar.filter(x=>x!=='其他熟悉食物');if(key==='other')s.otherSelected=active;if(key==='custom'){s.customSelected=active;const after=customNames();for(const name of after)if(!before.includes(name)&&!allergens.includes(name))s.allergy[name]=1;for(const name of before)if(!after.includes(name)&&!allergens.includes(name))delete s.allergy[name];root.querySelector('.custom-list').innerHTML=after.map(allergy).join('');bindAllergy();}const card=ev.target.closest('.custom-card');card.classList.toggle('chosen',active);const button=card.querySelector('.custom-check');button.textContent=active?'✓':'';button.setAttribute('aria-pressed',String(active));saveSettings();}));
  root.querySelector('[data-next]').onclick=()=>{if(s.index===0){s.page='home';s.initialized=true;saveSettings();onFinish(profilePayload());return;}const invalid=root.querySelector('[data-custom-input]');if(invalid&&customSelected(invalid.dataset.customInput)&&!s[invalid.dataset.customInput].trim()){invalid.setCustomValidity('Enter a value or clear the checkbox.');invalid.reportValidity();invalid.focus();return;}if(s.index===steps().length-1){s.done[s.active]='answered';s.active='';s.index=0;setup();}else{s.index++;setup();}};
  root.querySelector('[data-back]').onclick=()=>{s.index=Math.max(0,s.index-1);if(!s.index)s.active='';setup();};
}

restoreSettings();
s.active='';s.index=0;setup();
}

