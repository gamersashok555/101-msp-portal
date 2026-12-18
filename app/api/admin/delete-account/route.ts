import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  const fail = (error: string, status: number) =>
    NextResponse.json({ error }, { status });

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !anon || !key)
      return fail("Сервер не настроен", 500);

    const header = request.headers.get("authorization");

    if (!header?.startsWith("Bearer "))
      return fail("Необходима авторизация", 401);

    const token = header.slice(7);

    const auth = createClient(url, anon, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      },
      global: {
        headers: { Authorization: header }
      }
    });

    const admin = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const {
      data: { user },
      error
    } = await auth.auth.getUser(token);

    if (error || !user)
      return fail("Недействительная сессия", 401);

    const [role, active] = await Promise.all([
      auth.rpc("get_user_role"),
      auth.rpc("is_account_active")
    ]);

    if (
      role.error ||
      active.error ||
      role.data !== "admin" ||
      active.data !== true
    ) {
      return fail("Недостаточно полномочий", 403);
    }

    const body = await request.json().catch(() => null);
    const id = body?.id;

    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return fail("Некорректный аккаунт", 400);
    }

    if (id.toLowerCase() === user.id.toLowerCase())
      return fail("Нельзя удалить собственный аккаунт", 403);

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id,role")
      .eq("id", id)
      .single();

    if (targetError || !target) {
      console.error("ACCOUNT_PROFILE_LOOKUP_FAILED", {
        code: targetError?.code,
        message: targetError?.message,
        details: targetError?.details,
        hint: targetError?.hint
      });

      return fail("Аккаунт не найден", 404);
    }

    if (target.role === "admin")
      return fail("Удаление других администраторов запрещено", 403);

    const { error: deleteError } =
      await admin.auth.admin.deleteUser(id);

    if (deleteError) {
      console.error("ACCOUNT_DELETE_FAILED_V2", {
        name: deleteError.name,
        message: deleteError.message,
        status: deleteError.status,
        code: deleteError.code,
        stack: deleteError.stack
      });

      return fail(
        "Не удалось удалить аккаунт. Подробности записаны в серверный журнал.",
        409
      );
    }

    console.info("ACCOUNT_DELETE_SUCCESS");

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error("ACCOUNT_DELETE_UNEXPECTED_ERROR", error);

    return fail("Внутренняя ошибка сервера", 500);
  }
}