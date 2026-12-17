import { LANGUAGE_CODES, LANGUAGE_NAMES } from "@blinkdisk/constants/language";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@blinkdisk/ui/tooltip";
import valleyDay from "@desktop/assets/valley-day.webp";
import valleyNight from "@desktop/assets/valley-night.webp";
import { Email } from "@desktop/components/accounts/email";
import { AccountSelectDropdown } from "@desktop/components/accounts/select-dropdown";
import { Artwork } from "@desktop/components/artwork";
import { SignOutDialog } from "@desktop/components/dialogs/sign-out";
import {
  SettingsGroup,
  SettingsPanel,
  SettingsRow,
} from "@desktop/components/settings";
import { BackupNotifications } from "@desktop/components/settings/backup-notifications";
import { BackupPauses } from "@desktop/components/settings/backup-pauses";
import { StartupPreference } from "@desktop/components/settings/startup";
import { useUpdateAccountForm } from "@desktop/hooks/forms/use-update-account-form";
import { useUpdatePreferencesForm } from "@desktop/hooks/forms/use-update-preferences-form";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useAppVersion } from "@desktop/hooks/queries/use-app-version";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useSignOutDialog } from "@desktop/hooks/state/use-sign-out-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useEmailVisibility } from "@desktop/hooks/use-email-visibility";
import { useStore } from "@tanstack/react-form";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  EyeIcon,
  EyeOffIcon,
  LogInIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
} from "lucide-react";

export const Route = createFileRoute("/$accountId/account")({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useAppTranslation("settings.account");
  const { isOnlineAccount, accountId } = useAccountId();
  const { accounts } = useAccountList();
  const { data: version } = useAppVersion();
  const { openSignOutDialog } = useSignOutDialog();
  const hasAccounts = accounts.length > 0;

  return (
    <div className="app-page flex min-h-full flex-col overflow-y-auto">
      <div className="flex flex-col gap-9 compact:gap-5">
        <header className="flex items-center justify-between gap-4">
          <h1 className="page-title">{t("title")}</h1>
          {isOnlineAccount ? (
            <Button variant="secondary" size="sm" onClick={openSignOutDialog}>
              <LogOutIcon />
              {t("signOut.button")}
            </Button>
          ) : null}
        </header>
        {isOnlineAccount ? (
          <>
            <AccountSettingsSection key={accountId} />
            <SignOutDialog />
          </>
        ) : null}
        {!isOnlineAccount && <LocalAccountSection hasAccounts={hasAccounts} />}
        <PreferencesSettingsSection />
        <BackupPauses />
        <BackupNotifications />
      </div>
      {version ? (
        <footer className="text-muted-foreground mt-auto pt-8 text-center text-xs tabular-nums">
          {t("version", { version })}
        </footer>
      ) : null}
    </div>
  );
}

function AccountSettingsSection() {
  const { t } = useAppTranslation("settings.account");
  const { accountId } = useAccountId();
  const { isEmailVisible, toggleEmailVisibility } = useEmailVisibility();
  const { form, account, saveFailed, isPaused } = useUpdateAccountForm();
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const hasChanges = useStore(form.store, (state) => !state.isDefaultValue);

  if (account.isLoading) return <Skeleton height={150} borderRadius={16} />;
  if (!account.data || account.data.id !== accountId)
    return (
      <SettingsPanel>
        <SettingsRow title={t("profile.loadError")}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => account.refetch()}
            loading={account.isFetching}
          >
            {t("profile.retry")}
          </Button>
        </SettingsRow>
      </SettingsPanel>
    );

  const submitIfNeeded = () => {
    if (form.state.isSubmitting || form.state.isDefaultValue) return;
    void form.handleSubmit();
  };

  const nameHint = t(
    isPaused
      ? "profile.offline"
      : isSubmitting
        ? "profile.saving"
        : "profile.autosave",
  );

  return (
    <SettingsPanel>
      <form
        className="ph-no-capture contents"
        onSubmit={(e) => {
          e.preventDefault();
          submitIfNeeded();
        }}
        onBlur={(e) => {
          if (!(e.target instanceof HTMLInputElement)) return;
          if (!["firstName", "lastName"].includes(e.target.name)) return;

          if (
            e.relatedTarget instanceof HTMLInputElement &&
            e.currentTarget.contains(e.relatedTarget) &&
            ["firstName", "lastName"].includes(e.relatedTarget.name)
          ) {
            return;
          }

          submitIfNeeded();
        }}
      >
        <SettingsRow
          title={t("profile.fullName")}
          description={nameHint}
          className="[@media(max-height:36rem)]:py-3"
        >
          <div className="grid w-full items-start gap-3 md:w-88 md:grid-cols-2">
            <span id="account-name-help" className="sr-only" role="status">
              {nameHint}
            </span>
            <form.AppField name="firstName">
              {(field) => (
                <field.Text
                  autoComplete="given-name"
                  aria-describedby="account-name-help"
                  aria-invalid={field.state.meta.errors.length > 0}
                  readOnly={isSubmitting}
                  label={{
                    title: t("profile.firstName.label"),
                    labelClassName: "sr-only",
                  }}
                  placeholder={t("profile.firstName.placeholder")}
                />
              )}
            </form.AppField>
            <form.AppField name="lastName">
              {(field) => (
                <field.Text
                  autoComplete="family-name"
                  aria-describedby="account-name-help"
                  aria-invalid={field.state.meta.errors.length > 0}
                  readOnly={isSubmitting}
                  label={{
                    title: t("profile.lastName.label"),
                    labelClassName: "sr-only",
                  }}
                  placeholder={t("profile.lastName.placeholder")}
                />
              )}
            </form.AppField>
            {saveFailed && hasChanges ? (
              <p
                role="alert"
                className="text-destructive col-span-full text-sm"
              >
                {t("profile.saveError")}{" "}
                <button
                  type="submit"
                  className="font-medium underline underline-offset-2"
                >
                  {t("profile.retry")}
                </button>
              </p>
            ) : null}
          </div>
        </SettingsRow>
        <SettingsRow title={t("profile.email.label")}>
          <div className="flex min-w-0 items-center justify-end gap-2 md:w-88">
            <Email
              email={account.data.email}
              className="min-w-0 flex-1 text-sm md:text-right"
              hiddenVariant="blur"
            />
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={t(
                      isEmailVisible
                        ? "emailVisibility.hide"
                        : "emailVisibility.show",
                    )}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggleEmailVisibility}
                  >
                    {isEmailVisible ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                }
              />
              <TooltipContent>
                {t(
                  isEmailVisible
                    ? "emailVisibility.hide"
                    : "emailVisibility.show",
                )}
              </TooltipContent>
            </Tooltip>
          </div>
        </SettingsRow>
      </form>
    </SettingsPanel>
  );
}

const themes = [
  { value: "light", icon: SunIcon },
  { value: "dark", icon: MoonIcon },
  { value: "system", icon: MonitorIcon },
] as const;

function PreferencesSettingsSection() {
  const { t } = useAppTranslation("settings.account.preferences");
  const form = useUpdatePreferencesForm();

  return (
    <SettingsGroup title={t("title")}>
      <SettingsPanel>
        <SettingsRow
          title={t("theme.label")}
          description={t("theme.description")}
          className="[@media(max-height:36rem)]:py-3"
        >
          <form.AppField name="theme">
            {(field) => (
              <fieldset className="grid w-88 grid-cols-3 gap-3">
                <legend className="sr-only">{t("theme.label")}</legend>
                {themes.map(({ value, icon: Icon }) => (
                  <label
                    key={value}
                    className="group flex flex-col items-center gap-2"
                  >
                    <input
                      type="radio"
                      className="peer sr-only"
                      name={field.name}
                      value={value}
                      checked={field.state.value === value}
                      onChange={() => field.setValue(value)}
                    />
                    <span className="ring-offset-card peer-checked:ring-primary peer-focus-visible:outline-ring relative aspect-[1.8] w-full overflow-hidden rounded-lg ring-1 ring-foreground/10 ring-offset-2 transition-shadow peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[5px]">
                      <img
                        src={value === "dark" ? valleyNight : valleyDay}
                        alt=""
                        className="size-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                      />
                      {value === "system" ? (
                        <img
                          src={valleyNight}
                          alt=""
                          className="absolute inset-0 size-full object-cover transition-transform duration-300 [clip-path:inset(0_0_0_50%)] motion-safe:group-hover:scale-105"
                        />
                      ) : null}
                      {field.state.value === value ? (
                        <CheckIcon
                          className="bg-primary absolute right-1 top-1 size-4 rounded-full p-0.5 text-white ring-1 ring-white/90"
                          strokeWidth={3}
                        />
                      ) : null}
                    </span>
                    <span className="text-muted-foreground peer-checked:text-foreground flex items-center gap-1.5 text-[13px] font-medium">
                      <Icon className="size-3.5" />
                      {t(`theme.items.${value}`)}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          </form.AppField>
        </SettingsRow>
        <StartupPreference />
        {LANGUAGE_CODES.length > 1 && (
          <SettingsRow title={t("language.label")}>
            <form.AppField name="language">
              {(field) => (
                <field.Select
                  label={{
                    title: t("language.label"),
                    labelClassName: "sr-only",
                  }}
                  placeholder={t("language.label")}
                  triggerClassName="md:w-44"
                  items={LANGUAGE_CODES.map((code) => ({
                    value: code,
                    label: LANGUAGE_NAMES[code].name,
                  }))}
                />
              )}
            </form.AppField>
          </SettingsRow>
        )}
      </SettingsPanel>
    </SettingsGroup>
  );
}

const accountBenefits = [
  ["cloudblink", "chalet"],
  ["sync", "devices"],
  ["notifications", "mailbox"],
] as const;

function LocalAccountSection({ hasAccounts }: { hasAccounts: boolean }) {
  const { t } = useAppTranslation("settings.account.local");
  const { openAuthDialog } = useAuthDialog();

  return (
    <SettingsPanel>
      <SettingsRow
        title={t("title")}
        description={t(hasAccounts ? "switchHint" : "description")}
      >
        {hasAccounts ? (
          <AccountSelectDropdown>
            <Button size="sm" variant="secondary">
              {t("switch")}
              <ChevronsUpDownIcon />
            </Button>
          </AccountSelectDropdown>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => openAuthDialog("login")}
              size="sm"
            >
              <LogInIcon />
              {t("button")}
            </Button>
            <Button onClick={() => openAuthDialog("register")} size="sm">
              {t("register")}
            </Button>
          </div>
        )}
      </SettingsRow>
      <SettingsRow fullWidth>
        <ul className="grid grid-cols-3 gap-6 py-1">
          {accountBenefits.map(([feature, icon]) => (
            <li key={feature}>
              <Artwork name={icon} className="mb-2 size-12" />
              <h2 className="text-sm font-semibold">
                {feature === "cloudblink" ? (
                  <Link
                    to="/$accountId/cloudblink"
                    from="/$accountId"
                    className="text-accent-foreground inline-flex items-center gap-1 rounded-xs underline-offset-2 hover:underline"
                  >
                    {t("features.cloudblink.title")}
                    <ChevronRightIcon className="size-3.5" />
                  </Link>
                ) : (
                  t(`features.${feature}.title`)
                )}
              </h2>
              <p className="text-muted-foreground mt-1 text-[13px] leading-5">
                {t(`features.${feature}.description`)}
              </p>
            </li>
          ))}
        </ul>
      </SettingsRow>
    </SettingsPanel>
  );
}
