import { cookies, headers } from 'next/headers';
import { createHmac, timingSafeEqual } from 'crypto';
import { db } from '@/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
function secret() { const value=process.env.AUTH_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'local-development-only-change-me'); if(!value) throw new Error('AUTH_SECRET is required in production'); return value; }
export function sign(id:string) { const payload = Buffer.from(JSON.stringify({ id, exp: Date.now()+7*86400000 })).toString('base64url'); return payload+'.'+createHmac('sha256',secret()).update(payload).digest('base64url'); }
export function verify(token?:string) { if(!token) return null; const [payload,sig]=token.split('.'); if(!payload||!sig) return null; const expected=createHmac('sha256',secret()).update(payload).digest(); const actual=Buffer.from(sig,'base64url'); if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) return null; try { const parsed=JSON.parse(Buffer.from(payload,'base64url').toString()); return parsed.exp>Date.now() ? parsed.id as string : null; } catch {return null;} }
export async function currentUser() { const id=verify((await cookies()).get('session')?.value); if(!id) return null; const [user]=await db.select({id:users.id,name:users.name,email:users.email,role:users.role,targetExam:users.targetExam}).from(users).where(eq(users.id,id)); return user||null; }
export type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
export function requireUser(user:User|null): asserts user is User { if(!user) throw new ApiError(401,'Please sign in to continue.'); }
export function requireEditor(user:User|null): asserts user is User { requireUser(user); if(!['admin','manager'].includes(user.role)) throw new ApiError(403,'Content manager access required.'); }
export class ApiError extends Error { constructor(public status:number,message:string){super(message);} }
export async function checkOrigin(req:NextRequest) { if(['GET','HEAD','OPTIONS'].includes(req.method)) return; const origin=req.headers.get('origin'); const host=(await headers()).get('host'); if(origin && host && new URL(origin).host!==host) throw new ApiError(403,'Cross-origin request blocked.'); }
