export const inventoryCategories=["Coffee & Drinks","Cups & Serving","Paper & Restroom","Cleaning","Kitchen & Food","Other"] as const;
export type InventoryCategory=typeof inventoryCategories[number];
export type InventoryItem={
 id:string;name:string;category:InventoryCategory;unit:string;quantity:number;minimum_quantity:number;target_quantity:number;
 storage_location:string;notes:string;active:boolean;updated_at:string;created_at:string;
};
export type InventoryMovement={id:string;item_id:string;change_amount:number;quantity_after:number;note:string;actor_id:string;created_at:string};
export const inventoryStarterItems=[
 {name:"Coffee",category:"Coffee & Drinks",unit:"bags"},
 {name:"Decaf coffee",category:"Coffee & Drinks",unit:"bags"},
 {name:"Coffee creamer",category:"Coffee & Drinks",unit:"containers"},
 {name:"Sugar packets",category:"Coffee & Drinks",unit:"boxes"},
 {name:"Bottled water",category:"Coffee & Drinks",unit:"cases"},
 {name:"Hot cups",category:"Cups & Serving",unit:"sleeves"},
 {name:"Coffee cup lids",category:"Cups & Serving",unit:"sleeves"},
 {name:"Stirrers",category:"Cups & Serving",unit:"boxes"},
 {name:"Napkins",category:"Cups & Serving",unit:"packs"},
 {name:"Toilet paper",category:"Paper & Restroom",unit:"rolls"},
 {name:"Paper towels",category:"Paper & Restroom",unit:"rolls"},
 {name:"Hand soap",category:"Paper & Restroom",unit:"bottles"},
 {name:"Trash bags",category:"Cleaning",unit:"boxes"},
 {name:"Disinfectant wipes",category:"Cleaning",unit:"containers"}
] as const;
const isObject=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==="object"&&!Array.isArray(v);
const str=(v:unknown,max:number)=>typeof v==="string"&&v.trim().length<=max?v.trim():null;
const nonnegative=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=1000000?v:null;
export function validateInventoryItem(input:unknown){
 if(!isObject(input))return null;
 const name=str(input.name,120),category=input.category,unit=str(input.unit,30),
 minimum=nonnegative(input.minimum_quantity),target=nonnegative(input.target_quantity),
 location=str(input.storage_location,120),notes=str(input.notes,600);
 if(!name||name.length<2||!inventoryCategories.some(c=>c===category)||!unit||minimum===null||target===null||target<minimum||location===null||notes===null)return null;
 return {name,category:category as InventoryCategory,unit,minimum_quantity:minimum,target_quantity:target,storage_location:location,notes,active:input.active===undefined?true:input.active===true};
}
export function validateInventoryChange(input:unknown){
 if(!isObject(input))return null;
 const delta=input.delta, note=str(input.note,250);
 if(typeof delta!=="number"||!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>100000||note===null)return null;
 return {delta,note};
}
export function inventoryNeeded(item:InventoryItem){return Math.max(0,item.target_quantity-item.quantity)}
export function inventoryNeedsPurchasing(item:InventoryItem){return item.active&&(item.quantity===0||inventoryNeeded(item)>0)}
export function inventoryStatus(item:InventoryItem){return item.quantity===0?"Out of stock":item.quantity<=item.minimum_quantity?"Low stock":"In stock"}
