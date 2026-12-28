import { readPages } from "./read-pages";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TransactionItem } from "@/domain/transaction-item";

export async function getById(supabase: SupabaseClient, id: string): Promise<TransactionItem | null> {
  const { data, error } = await supabase
    .from("transaction_items")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function list(supabase: SupabaseClient): Promise<TransactionItem[]> {
  const { data, error } = await supabase.from("transaction_items").select("*");

  if (error) {
    throw error;
  }

  return data || [];
}

export async function listByHeaderId(supabase: SupabaseClient, headerId: string): Promise<TransactionItem[]> {
  return listByHeaderIds(supabase, [headerId]);
}

// Bound the UUID filter in the request URL independently of the response row cap.
const HEADER_BATCH_SIZE = 100;

export async function listByHeaderIds(supabase: SupabaseClient, headerIds: string[]): Promise<TransactionItem[]> {
  const ids = Array.from(new Set(headerIds));
  const items: TransactionItem[] = [];
  for (let i = 0; i < ids.length; i += HEADER_BATCH_SIZE) {
    const batch = ids.slice(i, i + HEADER_BATCH_SIZE);
    const rows = await readPages<TransactionItem>((from, to) =>
      supabase
        .from("transaction_items")
        .select("*", { count: "exact" })
        .in("header_id", batch)
        .order("created_at")
        .order("id")
        .range(from, to)
    );
    items.push(...rows);
  }
  return items;
}

export async function insert(supabase: SupabaseClient, item: Omit<TransactionItem, "id" | "created_at" | "updated_at">): Promise<TransactionItem> {
  const { data, error } = await supabase
    .from("transaction_items")
    .insert(item)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function update(supabase: SupabaseClient, id: string, item: Partial<Omit<TransactionItem, "id" | "created_at" | "updated_at">>): Promise<TransactionItem> {
  const { data, error } = await supabase
    .from("transaction_items")
    .update(item)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function remove(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("transaction_items").delete().eq("id", id);

  if (error) {
    throw error;
  }
}
