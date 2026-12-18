import React from 'react';

/** The logo. Logout and the theme switch are under Mer → Inställningar */
const SiteHeader = () => {
  return (
    <header className="mb-4 sm:mb-6">
      <img src="/pelletlogo.png" alt="PelletTracker" className="logo h-12 w-auto sm:h-20" />
    </header>
  );
};

export default SiteHeader;
