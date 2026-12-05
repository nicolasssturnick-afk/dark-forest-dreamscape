import { z } from 'zod';
import { WORLD } from './config/world';
import { MOCHILA } from './config/items';
const slot=z.object({item:z.string(),qtd:z.number().int().positive(),dur:z.number().nonnegative().optional(),raridade:z.enum(['comum','rara']).optional()}).nullable();
const loot=z.object({item:z.string().optional(),arma:z.string().optional(),nivel:z.number().optional(),qtd:z.number().int().nonnegative()});
export const saveSchema=z.object({
 version:z.literal(3),seed:z.literal(WORLD.seed),
 player:z.object({x:z.number().finite(),y:z.number().finite(),angle:z.number(),walk:z.number(),health:z.number().min(0).max(100),stamina:z.number().min(0).max(100),souls:z.number().nonnegative()}),
 seconds:z.number().nonnegative(),slots:z.array(slot).length(MOCHILA.slots),
 explored:z.array(z.string()),revealedObjects:z.record(z.string(),z.object({x:z.number(),y:z.number(),kind:z.string()})),
 resources:z.record(z.string(),z.object({hits:z.number().int().nonnegative(),exhaustedDay:z.number().nullable()})),
 chests:z.record(z.string(),z.array(loot)),
 combat:z.object({weaponIndex:z.number().int().min(0).max(2),mag:z.record(z.string(),z.number().nonnegative()),reserve:z.record(z.string(),z.number().nonnegative()),killed:z.number().int().nonnegative()}),
});
export type SavedGame=z.infer<typeof saveSchema>;
export const SAVE_KEY='darkflorest_world_v3';
export function loadGame(): SavedGame|null {
 try {const raw=localStorage.getItem(SAVE_KEY);if(!raw)return null;const result=saveSchema.safeParse(JSON.parse(raw));if(!result.success)return null;
 const saved=result.data;
 saved.slots=saved.slots.map(slot=>slot&&(slot.item==='agua'||slot.item==='comida')?null:slot);
 for(const [id,entries] of Object.entries(saved.chests))saved.chests[id]=entries.filter(e=>e.item!=='agua'&&e.item!=='comida');
 return saved;}catch{return null;}
}
export function writeGame(save: SavedGame) {try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));return true;}catch{return false;}}
