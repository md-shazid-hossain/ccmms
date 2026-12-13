import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { Account } from '../database/entities/account.entity';
import { Session } from '../database/entities/session.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectRepository(Account) private accountRepo: Repository<Account>,
    @InjectRepository(Session) private sessionRepo: Repository<Session>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: string; sid: string; role: string }) {
    const session = await this.sessionRepo.findOne({
      where: {
        id: payload.sid,
        accountId: payload.sub,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });

    if (!session) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const account = await this.accountRepo.findOne({
      where: { id: payload.sub },
    });

    if (!account || !account.active) {
      throw new UnauthorizedException('Account is inactive or unavailable');
    }

    return {
      id: account.id,
      role: account.role,
      email: account.email,
      sessionId: session.id,
    };
  }
}
