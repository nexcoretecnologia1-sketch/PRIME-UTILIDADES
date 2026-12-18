import { Link2 } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { PainelPortal } from "@/components/PainelPortal";

export default function PortalPM() {
  return (
    <>
      <Cabecalho titulo="Portal do PM" icone={<Link2 />} sub="Link de autoatendimento do efetivo: cadastro, foto 3x4, PIN, férias e assinaturas" />
      <PainelPortal />
    </>
  );
}
