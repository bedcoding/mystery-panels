import type {
  CompiledCase,
  FactRef,
  SupportRef,
} from "@mystery-panels/domain";

export function investigationFactLabel(
  compiledCase: CompiledCase,
  reference: FactRef | SupportRef,
): string {
  if (reference.kind === "finding") {
    return compiledCase.indexes.findings.get(reference.id)?.label ?? reference.id;
  }
  if (reference.kind === "statement") {
    const statement = compiledCase.indexes.statements.get(reference.id);
    const person = statement
      ? compiledCase.indexes.persons.get(statement.personId)
      : undefined;
    return statement
      ? `${person?.name ?? "인물"}: “${statement.text}”`
      : reference.id;
  }
  return (
    compiledCase.indexes.contradictions.get(reference.id)?.label ?? reference.id
  );
}
