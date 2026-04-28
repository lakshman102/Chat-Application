import type { AuthUser } from "@workspace/api-client-react";

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface AuthedRequest {
      user: User;
    }

    interface Request {
      isAuthenticated(): this is AuthedRequest;
      user?: User | undefined;
    }
  }
}

export {};
