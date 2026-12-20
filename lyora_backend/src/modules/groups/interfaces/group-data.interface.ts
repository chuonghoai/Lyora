export interface GroupJoinQuestion {
  id: string;
  question: string;
  required: boolean;
}

export interface GroupRule {
  id: string;
  title: string;
  description: string;
}

export interface GroupJoinAnswer {
  questionId: string;
  question: string;
  answer: string;
}
