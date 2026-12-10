import ConfirmDialog from '@/components/ui/ConfirmDialog'

// The Archive and Mark as Restored confirm dialogs. Display only: the page owns the state.
export default function AdvisoryConfirmDialogs({
  deletingAdvisory,
  archiving,
  onConfirmArchive,
  onCancelArchive,
  restoringAdvisory,
  markingRestored,
  onConfirmRestored,
  onCancelRestored,
}) {
  return (
    <>
      {deletingAdvisory && (
        <ConfirmDialog
          title="Archive Advisory"
          confirmLabel="Archive"
          loading={archiving}
          onConfirm={onConfirmArchive}
          onClose={onCancelArchive}
        >
          Are you sure you want to archive "
          <span className="font-semibold">{deletingAdvisory.title}</span>"? It will be hidden
          from consumers, but you can restore it later from the archive.
        </ConfirmDialog>
      )}

      {restoringAdvisory && (
        <ConfirmDialog
          title="Mark as Restored"
          confirmLabel="Mark as Restored"
          tone="success"
          loading={markingRestored}
          onConfirm={onConfirmRestored}
          onClose={onCancelRestored}
        >
          Power has been restored for "
          <span className="font-semibold">{restoringAdvisory.title}</span>"? The restoration
          time will be recorded as now and the advisory will move to Completed.
        </ConfirmDialog>
      )}
    </>
  )
}