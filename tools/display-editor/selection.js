// Prefer the actual clicked text node, including repeated labels in scrolling copies.
export function selectedRegion(target,regions){
 const text=target.closest('[data-display-text]')||target.querySelector('[data-display-text]');
 if(text&&regions['text:'+text.dataset.displayText])return 'text:'+text.dataset.displayText;
 for(let node=target;node;node=node.parentElement){
  const entry=Object.entries(regions).find(([,selector])=>node.matches(selector));
  if(entry)return entry[0];
 }
 return null;
}
