import type { ExperienceLevel } from "../../../shared/domain";
import { useI18n } from "../i18n";

/** "0–2 years" with the numeric range isolated as LTR so it never flips inside RTL text. */
export function ExperienceLabel({ level }: { level: ExperienceLevel }) {
  const { t } = useI18n();
  return (
    <>
      <bdi dir="ltr">{level.replace("-", "–")}</bdi> {t("common.years")}
    </>
  );
}
