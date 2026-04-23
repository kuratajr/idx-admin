import { IdxTab } from "@/components/idx-tab"
import { useTranslation } from "react-i18next"

export default function IdxConfigsPage() {
    const { t } = useTranslation()
    return (
        <div className="px-3">
            <div className="flex mt-6 mb-4">
                <IdxTab className="flex-1 mr-4 sm:max-w-[40%]" />
            </div>
            <p className="mt-2 text-sm text-foreground/60">{t("ComingSoon")}</p>
        </div>
    )
}

