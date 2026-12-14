import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Browser, Page } from 'playwright';

export class BumblebeeAuthenticationError extends BadRequestException {
  constructor(
    public readonly serverCode: number | undefined,
    public readonly remainingAttempts?: number,
  ) {
    super(
      `HikCentral отклонил вход${serverCode === undefined ? '' : ` (код ${serverCode})`}.` +
        (remainingAttempts === undefined
          ? ''
          : ` Осталось попыток: ${remainingAttempts}.`) +
        ' Проверьте логин и пароль СКУД в настройках интеграции.',
    );
  }
}

type LoginPayload = {
  SID?: string;
  Login?: { SID?: string };
  ResponseStatus?: {
    ErrorCode?: number;
    Data?: { Login?: { SID?: string; RemainingLoginNumber?: number } };
  };
};

export function readBumblebeeLogin(payload: LoginPayload): string {
  const status = payload?.ResponseStatus;
  const login = status?.Data?.Login;
  if (typeof status?.ErrorCode === 'number' && status.ErrorCode !== 0) {
    throw new BumblebeeAuthenticationError(
      status.ErrorCode,
      login?.RemainingLoginNumber,
    );
  }
  const sid = payload?.SID ?? payload?.Login?.SID ?? login?.SID;
  if (typeof sid !== 'string' || !sid.trim()) {
    throw new BadRequestException(
      'HikCentral не вернул сессию после входа. Проверьте учётные данные СКУД.',
    );
  }
  return sid;
}

@Injectable()
export class BumblebeeLoginClient {
  constructor(private readonly configService: ConfigService) {}

  async login(config: {
    baseUrl?: string;
    username?: string;
    password?: string;
  }): Promise<{ page: Page; browser: Browser; sid: string }> {
    if (!config.baseUrl || !config.username || !config.password) {
      throw new BadRequestException(
        'Укажите адрес, логин и пароль HikCentral в настройках интеграции.',
      );
    }
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({
      channel:
        this.configService.get<string>('HIKCENTRAL_BROWSER_CHANNEL') ||
        (process.platform === 'win32' ? 'chrome' : undefined),
      headless: true,
      args: [
        '--ignore-certificate-errors',
        '--no-sandbox',
        '--disable-setuid-sandbox',
      ],
    });
    try {
      const context = await browser.newContext({ ignoreHTTPSErrors: true });
      const page = await context.newPage();
      await page.setViewportSize({ width: 1920, height: 1080 });
      const baseUrl = config.baseUrl.replace(/\/$/, '');
      await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('input#username').fill(config.username);
      await page.locator('input#password').fill(config.password);
      const [response] = await Promise.all([
        page.waitForResponse(
          (response) => {
            const url = new URL(response.url());
            return (
              url.origin === new URL(baseUrl).origin &&
              /\/Login$/i.test(url.pathname)
            );
          },
          { timeout: 20000 },
        ),
        page
          .locator('button:has-text("Вход в систему"), button:has-text("Вход")')
          .first()
          .click(),
      ]);
      if (!response.ok()) {
        throw new BadRequestException(
          `Сервер входа HikCentral вернул HTTP ${response.status()}.`,
        );
      }
      const sid = readBumblebeeLogin((await response.json()) as LoginPayload);
      return { page, browser, sid };
    } catch (error) {
      await browser.close();
      throw error;
    }
  }
}
