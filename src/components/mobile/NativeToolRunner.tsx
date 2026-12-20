import type { Tool } from "@/lib/registry";
import { InAppStudio } from "./InAppStudio";
import { CALC_TIME_COLOR_SLUGS, CalcTimeColorToolsMobile } from "./tools/CalcTimeColorToolsMobile";
import { DATA_FORMAT_SLUGS, DataFormatToolsMobile } from "./tools/DataFormatToolsMobile";
import { DEV_CRYPTO_SLUGS, DevCryptoToolsMobile } from "./tools/DevCryptoToolsMobile";
import { MEDIA_FILE_AUDIO_SLUGS, MediaFileAudioToolsMobile } from "./tools/MediaFileAudioToolsMobile";
import { NATIVE_PDF_SLUGS, PdfToolsMobile } from "./tools/PdfToolsMobile";
import { TEXT_TOOL_SLUGS, TextToolsMobile } from "./tools/TextToolsMobile";

export function NativeToolRunner({ tool }: { tool: Tool }) {
  const { slug } = tool;

  if (TEXT_TOOL_SLUGS.has(slug)) return <TextToolsMobile slug={slug} />;
  if (CALC_TIME_COLOR_SLUGS.has(slug)) return <CalcTimeColorToolsMobile slug={slug} title={tool.name} />;
  if (DATA_FORMAT_SLUGS.has(slug)) return <DataFormatToolsMobile slug={slug} />;
  if (DEV_CRYPTO_SLUGS.has(slug)) return <DevCryptoToolsMobile slug={slug} />;
  if (NATIVE_PDF_SLUGS.has(slug)) return <PdfToolsMobile slug={slug} />;
  if (MEDIA_FILE_AUDIO_SLUGS.has(slug)) return <MediaFileAudioToolsMobile slug={slug} />;

  return <InAppStudio tool={tool} />;
}
