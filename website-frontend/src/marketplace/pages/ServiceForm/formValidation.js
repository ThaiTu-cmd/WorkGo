// Pure validation returns message keys unless a locale translator is supplied.
export const TITLE_MIN=15, TITLE_MAX=100, DESC_MIN=20, PRICE_MIN=50000, PRICE_MAX=100000000;
const messageKey=key=>key;
export function stripHtmlTags(s){return String(s??'').replace(/<[^>]*>/g,'');}
export function sanitizeText(s){return stripHtmlTags(s).replace(/\s+/g,' ').trim();}
export function validateTitle(raw,tr=messageKey){const text=sanitizeText(raw);if(text.length<TITLE_MIN)return tr('titleMin',{min:TITLE_MIN,max:TITLE_MAX});if(text.length>TITLE_MAX)return tr('titleMax',{length:text.length,max:TITLE_MAX});return null;}
export function validateDescription(raw,tr=messageKey){return sanitizeText(raw).length<DESC_MIN?tr('descriptionMin',{min:DESC_MIN}):null;}
export function validatePrice(raw,tr=messageKey){const value=Number(raw);if(!Number.isFinite(value)||value<=0)return tr('pricePositive');if(value<PRICE_MIN)return tr('priceMin',{min:PRICE_MIN});if(value>PRICE_MAX)return tr('priceMax',{max:PRICE_MAX});return null;}
export function validatePackagePrices(packages={},tr=messageKey){
 for(const tier of ['basic','standard','premium']){const error=validatePrice(packages[tier]?.price,tr);if(error)return tr('packageError',{tier:tr(tier),error});}
 const [basic,standard,premium]=['basic','standard','premium'].map(tier=>Number(packages[tier].price));return basic<standard&&standard<premium?null:tr('priceOrder');
}
export function validateAddons(addons=[],tr=messageKey){for(const [i,addon] of addons.entries()){
 const index=i+1;if(sanitizeText(addon.name).length<3)return tr('addonName',{index});const price=Number(addon.price);if(!Number.isFinite(price)||price<=0)return tr('addonPositive',{index});if(price>PRICE_MAX)return tr('addonMax',{index,max:PRICE_MAX});
}return null;}
export const isHttpUrl = (value) => /^https?:\/\/\S+$/i.test(String(value ?? '').trim());

export function clampPrice(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > PRICE_MAX) return PRICE_MAX;
  return value;
}
