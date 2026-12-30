"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as q from "@/lib/queries";
import { STATUSES } from "@/lib/types";
import { MESSAGE_TYPES } from "@/lib/messages";

const Id = z.string().min(1).max(200), Day = z.iso.date().nullable();
const Type = z.enum(Object.keys(MESSAGE_TYPES) as [string, ...string[]]), Lang = z.enum(["en", "fr"]);
const done = () => revalidatePath("/", "layout");
export async function changeStatus(id: string, status: string) { q.setStatus(Id.parse(id), z.enum(STATUSES).parse(status)); done(); }
export async function changeFavorite(id: string, on: boolean) { q.setFavorite(Id.parse(id), z.boolean().parse(on)); done(); }
export async function changeNotes(id: string, notes: string) { q.setNotes(Id.parse(id), z.string().max(20000).parse(notes)); done(); }
export async function changeFollowUp(id: string, date: string | null) { q.setFollowUp(Id.parse(id), Day.parse(date)); done(); }
export async function snooze(id: string, days: number) { q.setFollowUp(Id.parse(id), q.today(z.number().int().min(1).max(365).parse(days))); done(); }
export async function storeMessage(id: string, type: string, lang: string, subject: string, body: string) { q.saveMessage(Id.parse(id), Type.parse(type), Lang.parse(lang), z.string().max(500).parse(subject), z.string().max(20000).parse(body)); done(); }
export async function resetMessage(id: string, type: string, lang: string) { q.deleteMessage(Id.parse(id), Type.parse(type), Lang.parse(lang)); done(); }
export async function decide(a: string, b: string, keep: string | null) { q.decideDuplicate(Id.parse(a), Id.parse(b), Id.nullable().parse(keep)); done(); }
export async function restore(id: string) { q.restoreDuplicate(Id.parse(id)); done(); }
