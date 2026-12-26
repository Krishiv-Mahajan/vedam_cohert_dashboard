/**
 * Turns a refusal from submit_contribution_appeal into a sentence a member can
 * act on, without echoing database detail back to them.
 */
export function appealFailureMessage(message: string): string {
  if (message.includes("already has your appeal")) {
    return "You have already appealed this decision.";
  }

  if (message.includes("Only the member whose claim it is")) {
    return "That decision is not yours to appeal.";
  }

  if (message.includes("Give the grounds")) {
    return "Give the grounds for the appeal.";
  }

  if (message.includes("contribution appeals policy")) {
    return "Appeals are not open yet: the programme has not set a filing window.";
  }

  if (message.includes("filing window closed")) {
    return "The window for appealing this decision has closed.";
  }

  return "Could not file the appeal. Try again in a moment.";
}
