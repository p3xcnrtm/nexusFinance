import TransactionReview from './TransactionReview';

export default function Deposits() {
  return (
    <TransactionReview
      type="deposit"
      title="Deposits"
      description="Approve a request to add the amount to that client's available balance. Reject it and the balance stays unchanged."
    />
  );
}
