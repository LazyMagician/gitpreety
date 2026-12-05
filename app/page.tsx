import { listThemes } from "@/lib/themes";
import Builder from "./builder";

export default function Home() {
  return <Builder themes={listThemes()} />;
}
