import { useToast } from './useToast'

export function useFeedback() {
  const toast = useToast()

  return {
    showSuccess: (message: string) => toast.success(message),
    showError: (message: string) => toast.error(message),
    showInfo: (message: string) => toast.info(message),
    showWarning: (message: string) => toast.warning(message),
  }
}
