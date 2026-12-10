import { getTranslations } from "next-intl/server";

import { OnboardingPathChoiceCards } from "@/components/onboarding/onboarding-path-choice-cards";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";

export async function OnboardingPathChoice() {
  const [t, freeSeatPoolSize] = await Promise.all([
    getTranslations("onboarding"),
    getFreeSeatPoolSize(),
  ]);

  return (
    <OnboardingPathChoiceCards
      choiceTitle={t("choiceTitle")}
      createTitle={t("choiceCreateTitle")}
      createLead={t("choiceCreateLead")}
      createRuleLabel={t("choiceCreateRuleLabel")}
      createRuleTrial={t("choiceCreateRuleTrial", { count: freeSeatPoolSize })}
      createRulePaid={t("choiceCreateRulePaid")}
      createCta={t("choiceCreateCta")}
      joinTitle={t("choiceJoinTitle")}
      joinLead={t("choiceJoinLead")}
      joinRuleLabel={t("choiceJoinRuleLabel")}
      joinRule={t("choiceJoinRule")}
      joinCta={t("choiceJoinCta")}
    />
  );
}
