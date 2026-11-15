'use client';

import { useTranslation } from 'react-i18next';

export default function HomeSectionHeading({
  titleKey,
  children,
}: {
  titleKey: string;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="home-section-heading">
      <h2>
        <span>{t(titleKey)}</span>
      </h2>
      {children && <div className="home-section-intro">{children}</div>}
    </div>
  );
}
