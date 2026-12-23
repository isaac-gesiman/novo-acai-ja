import { Profile } from '../auth.constants';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  status: string;
  sessionId: string;
  profiles: Profile[];
  permissions: string[];
}

export interface JwtAccessPayload {
  sub: string;
  sid: string;
  typ: 'access';
  iat?: number;
  exp?: number;
}
