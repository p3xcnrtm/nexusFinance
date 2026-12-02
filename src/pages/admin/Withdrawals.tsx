import TransactionReview from './TransactionReview';

export default function Withdrawals() {
  return (
    <TransactionReview
      type="withdrawal"
      title="Withdrawals"
      description="Approve a request to confirm the payout. Reject it to return the held amount to the client's available balance."
    />
  );
}
