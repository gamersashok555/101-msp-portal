import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const requestUrl = new URL(request.url);
    const local = process.env.NODE_ENV !== "production" &&
      ["localhost", "127.0.0.1"].includes(requestUrl.hostname);
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (local ? requestUrl.origin : "");

    if (!url || !anonKey || !serviceKey || !siteUrl) {
      return NextResponse.json(
        { error: "Сервер не настроен" },
        { status: 500 }
      );
    }

    const redirectUrl = new URL("/", siteUrl);
    if (redirectUrl.protocol !== "https:" &&
        !(redirectUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(redirectUrl.hostname))) {
      return NextResponse.json({ error: "Некорректный адрес портала" }, { status: 500 });
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Необходима авторизация" },
        { status: 401 }
      );
    }

    const token = authorization.slice(7);

    const authClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Недействительная сессия" },
        { status: 401 }
      );
    }

    const { data: profile, error: profileError } = await adminClient
  .from("profiles")
  .select("id, role, is_blocked")
  .eq("id", user.id)
  .single();

if (profileError || !profile) {
  console.error("Invitation actor profile lookup failed", profileError?.code);

  return NextResponse.json(
    { error: "Не удалось получить профиль пользователя" },
    { status: 500 }
  );
}

if (profile.is_blocked) {
  return NextResponse.json(
    { error: "Ваш аккаунт заблокирован" },
    { status: 403 }
  );
}

if (profile.role !== "admin") {
  return NextResponse.json(
    { error: "Требуется роль администратора" },
    { status: 403 }
  );
}

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
    }

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const role = body.role;
    const personnelId = body.personnel_id;

    const allowedRoles = [
      "officer",
      "instructor",
    ];

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { error: "Некорректная электронная почта" },
        { status: 400 }
      );
    }

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: "Недопустимая роль" },
        { status: 400 }
      );
    }

    if (
      typeof personnelId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        personnelId
      )
    ) {
      return NextResponse.json(
        { error: "Выберите военнослужащего" },
        { status: 400 }
      );
    }

    const { data: personnel, error: personnelError } =
      await adminClient
        .from("personnel")
        .select("id, full_name, profile_id, status")
        .eq("id", personnelId)
        .single();

    if (personnelError || !personnel) {
      return NextResponse.json(
        { error: "Военнослужащий не найден" },
        { status: 404 }
      );
    }

    if (personnel.profile_id) {
      return NextResponse.json(
        { error: "Военнослужащий уже привязан к аккаунту" },
        { status: 409 }
      );
    }

    if (personnel.status !== "На службе") {
      return NextResponse.json(
        { error: "Военнослужащий не находится на службе" },
        { status: 400 }
      );
    }

    const { error: expirationError } = await adminClient
      .from("user_invitations")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString());

    if (expirationError) {
      return NextResponse.json(
        { error: "Не удалось обработать приглашения" },
        { status: 500 }
      );
    }

    const { data: invitation, error: invitationError } =
      await adminClient
        .from("user_invitations")
        .insert({
          email,
          role,
          personnel_id: personnelId,
          invited_by: user.id,
        })
        .select("id, invitation_token")
        .single();

    if (invitationError || !invitation) {
      if (invitationError?.code === "23505") {
        return NextResponse.json(
          {
            error:
              "Для этой почты или военнослужащего уже существует активное приглашение",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: "Не удалось создать приглашение" },
        { status: 500 }
      );
    }

    const { data: invited, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(
        email,
        {
          redirectTo: redirectUrl.toString(),
          data: {
            invitation_token: invitation.invitation_token,
            full_name: personnel.full_name,
          },
        }
      );

    if (inviteError) {
      await adminClient
        .from("user_invitations")
        .update({ status: "cancelled" })
        .eq("id", invitation.id)
        .eq("status", "pending");

      console.error("Invitation failed", inviteError.code || inviteError.status);

      return NextResponse.json(
        {
          error:
            "Не удалось отправить приглашение. Возможно, аккаунт уже существует.",
        },
        { status: 400 }
      );
    }

    if (!invited?.user) {
      return NextResponse.json(
        { error: "Не удалось подтвердить создание аккаунта. Проверьте реестр аккаунтов." },
        { status: 502 }
      );
    }

    // The existing auth.users trigger creates the profile and links personnel.
    const { data: linked, error: linkError } = await adminClient
      .from("personnel")
      .select("id")
      .eq("id", personnelId)
      .eq("profile_id", invited.user.id)
      .maybeSingle();
    if (linkError || !linked) {
      return NextResponse.json(
        { error: "Аккаунт создан, но не удалось подтвердить привязку. Проверьте реестр аккаунтов." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Приглашение успешно отправлено",
      personnel_name: personnel.full_name,
    });
  } catch {
    console.error("Invitation API internal error");

    return NextResponse.json(
      { error: "Внутренняя ошибка сервера" },
      { status: 500 }
    );
  }
}