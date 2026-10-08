import { useToast } from './useToast'

type UseFeedbackApi = {
  showSuccess: (message: string) => number
  showError: (message: string) => number
  showInfo: (message: string) => number
  showWarning: (message: string) => number
  /** Only for invoice created (when the editor leaves at once), invoice paid and year closed. */
  showMilestone: (message: string) => number
}

export function useFeedback(): UseFeedbackApi {
  const toast = useToast()

  return {
    showSuccess: (message: string) => toast.success(message),
    showError: (message: string) => toast.error(message),
    showInfo: (message: string) => toast.info(message),
    showWarning: (message: string) => toast.warning(message),
    showMilestone: (message: string) => toast.milestone(message)
  }
}
