import { cookies } from "next/headers";
import { AppError } from "./api";
import { sha256Hex, signPayload, verifySignedPayload } from "./crypto";
import { getPrisma } from "./prisma";
import { getRawStore } from "./store";
import type { GuestSessionRecord, UserRecord, UserRole } from "./types";

export const STAFF_COOKIE = "tycoo_staff";
export const GUEST_COOKIE = "tycoo_guest";

export interface StaffSession {
  userId: string;
  restaurantId: string | null;
  role: UserRole;
  name: string;
  email: string;
}

export async function setStaffCookie(user: UserRecord): Promise<void> {
  const payload = Buffer.from(
    JSON.stringify({
      userId: user.id,
      restaurantId: user.restaurantId,
      role: user.role,
      name: user.name,
      email: user.email,
      iat: Date.now(),
    })
  ).toString("base64url");
  const jar = await cookies();
  jar.set(STAFF_COOKIE, signPayload(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.NODE_ENV === "production" &&
      Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")),
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearStaffCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(STAFF_COOKIE);
}

export async function getStaffSession(): Promise<StaffSession | null> {
  const jar = await cookies();
  const raw = jar.get(STAFF_COOKIE)?.value;
  if (!raw) return null;
  const verified = verifySignedPayload(raw);
  if (!verified) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(verified, "base64url").toString("utf8")
    ) as StaffSession;

    if (process.env.DATABASE_URL) {
      const pgUser = await getPrisma().user.findUnique({
        where: { id: parsed.userId },
      });
      if (pgUser) {
        if (!pgUser.isActive) return null;
        return {
          userId: pgUser.id,
          restaurantId: pgUser.restaurantId,
          role: pgUser.role,
          name: pgUser.name,
          email: pgUser.email,
        };
      }
    }

    const db = getRawStore();
    const user = db.users.find((u) => u.id === parsed.userId && u.isActive);
    if (!user) return null;
    return {
      userId: user.id,
      restaurantId: user.restaurantId,
      role: user.role,
      name: user.name,
      email: user.email,
    };
  } catch {
    return null;
  }
}

export async function requireStaffRoles(
  roles: UserRole[]
): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Please sign in to continue.", 401);
  }
  if (!roles.includes(session.role)) {
    throw new AppError(
      "FORBIDDEN",
      "You do not have permission for this action.",
      403
    );
  }
  return session;
}

export async function setGuestCookie(rawToken: string): Promise<void> {
  const jar = await cookies();
  jar.set(GUEST_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.NODE_ENV === "production" &&
      Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")),
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function clearGuestCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(GUEST_COOKIE);
}

export async function getGuestSession(): Promise<GuestSessionRecord | null> {
  const jar = await cookies();
  const raw = jar.get(GUEST_COOKIE)?.value;
  if (!raw) return null;
  const hash = sha256Hex(raw);

  if (process.env.DATABASE_URL) {
    const pgSession = await getPrisma().guestSession.findUnique({
      where: { sessionTokenHash: hash },
    });
    if (pgSession) {
      return {
        id: pgSession.id,
        restaurantId: pgSession.restaurantId,
        diningGroupId: pgSession.diningGroupId,
        sessionTokenHash: pgSession.sessionTokenHash,
        presenceVerifiedAt: pgSession.presenceVerifiedAt?.toISOString() ?? null,
        presenceMethod: pgSession.presenceMethod,
        isActive: pgSession.isActive,
        lastSeenAt: pgSession.lastSeenAt.toISOString(),
        createdAt: pgSession.createdAt.toISOString(),
      };
    }
  }

  const db = getRawStore();
  const session = db.guestSessions.find((s) => s.sessionTokenHash === hash);
  return session ?? null;
}

export async function requireActiveGuestSession(): Promise<GuestSessionRecord> {
  const session = await getGuestSession();
  if (!session) {
    throw new AppError(
      "SESSION_EXPIRED",
      "Your table session has ended. Please scan the table QR code again.",
      401
    );
  }

  if (process.env.DATABASE_URL) {
    const group = await getPrisma().diningGroup.findUnique({
      where: {
        restaurantId_id: {
          restaurantId: session.restaurantId,
          id: session.diningGroupId,
        },
      },
    });
    if (!session.isActive || !group || group.status !== "OPEN") {
      throw new AppError(
        "SESSION_CLOSED",
        "Your bill is closed. Please scan the table QR code again to start a new order.",
        409
      );
    }
    return session;
  }

  const db = getRawStore();
  const group = db.diningGroups.find(
    (g) =>
      g.restaurantId === session.restaurantId && g.id === session.diningGroupId
  );
  if (!session.isActive || !group || group.status !== "OPEN") {
    throw new AppError(
      "SESSION_CLOSED",
      "Your bill is closed. Please scan the table QR code again to start a new order.",
      409
    );
  }
  session.lastSeenAt = new Date().toISOString();
  return session;
}
