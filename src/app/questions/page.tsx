import { QuestionCollection } from "@/features/questions/editor";

export default function QuestionsPage() {
  return (
    <>
      <div className="page-heading compact">
        <span className="eyebrow">A LITTLE PREPARATION</span>
        <h1>Think it through.</h1>
        <p>Prepare an answer without a company or job description.</p>
      </div>
      <QuestionCollection applicationId={null} />
    </>
  );
}
