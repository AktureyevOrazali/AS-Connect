import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { RequestUser } from '../interfaces/request-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { isDemoAccount } from '../demo-accounts';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      passReqToCallback: true,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(
    req: { path: string; method: string },
    payload: JwtPayload,
  ): Promise<RequestUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { person: { select: { departmentId: true } } },
    });
    const demo =
      !!user &&
      payload.demo === true &&
      isDemoAccount(user.email) &&
      this.configService.get<string>('DEV_FREE_LOGIN') === 'true' &&
      !user.personId &&
      !user.isActive &&
      user.role === payload.role;
    if (
      !user ||
      (!user.isActive && !demo) ||
      (isDemoAccount(user.email) && !demo)
    ) {
      throw new UnauthorizedException(
        'Account is disabled or no longer exists',
      );
    }
    if ((payload.credentialVersion ?? 0) !== (user.credentialVersion ?? 0))
      throw new UnauthorizedException('Пароль изменён. Войдите снова.');
    if (
      user.mustChangePassword &&
      !(
        (req.method === 'GET' && req.path === '/api/auth/me') ||
        (req.method === 'POST' && req.path === '/api/auth/change-password')
      )
    )
      throw new ForbiddenException(
        'Перед началом работы смените временный пароль.',
      );
    return {
      userId: user.id,
      email: user.email,
      role: user.role,
      personId: user.personId,
      departmentId: user.person?.departmentId ?? null,
      ...(user.managedOrganizationId
        ? { managedOrganizationId: user.managedOrganizationId }
        : {}),
    };
  }
}
