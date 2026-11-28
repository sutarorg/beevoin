/**
 * Logo slot configuration.
 *
 * BLOCKER: the original Beevo logo (transparent black) could not be retrieved — the supplied
 * Google Drive link returns "Not Found". When the original file is supplied:
 *   1. Put the untouched master at  public/brand/beevo-logo-black.(svg|png)
 *   2. Create a white variant ONLY for dark backgrounds at public/brand/beevo-logo-white.(svg|png)
 *   3. Fill in `logo` below with the file's exact intrinsic width/height (never stretch or crop).
 * Until then <Logo/> renders the product name as plain text — this is NOT a designed logo.
 */
export interface LogoAsset {
  black: string;
  white: string;
  width: number;
  height: number;
}

export const logo: LogoAsset | null = null;
