
'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { reopenAssignment } from '@/lib/dispatch/reopenAssignment'
import { PageLoading } from "@/components/ui/Skeleton";
import { toast } from '@/lib/toast'
import VideoDropdown from '@/components/dispatch/VideoDropdown'
import { issueLabel } from '@/lib/issueCodes'
import Alert from '@/components/ui/Alert'
import TicketDetailHeader from '@/components/dispatch/TicketDetailHeader'
import BackToDispatchLink from '@/components/dispatch/BackToDispatchLink'
import ReporterInfo from '@/components/dispatch/ReporterInfo'
import PhotoDropdown from '@/components/dispatch/PhotoDropdown'
import MapModal from '@/components/dispatch/MapModal'
import AttemptReviewCard from '@/components/dispatch/AttemptReviewCard'
import ReopenLinemanSelect from '@/components/dispatch/ReopenLinemanSelect'

export default function ReopenReviewPage() {
  const { reopenId } = useParams()
  const router = useRouter()

  const [reopen, setReopen] = useState(null)
  const [report, setReport] = useState(null)
  const [reporterName, setReporterName] = useState('')
  const [originalAssignment, setOriginalAssignment] = useState(null)
  const [allAttempts, setAllAttempts] = useState([])
  const [originalPhotoUrl, setOriginalPhotoUrl] = useState(null)
  const [newPhotoUrl, setNewPhotoUrl] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [reviewNote, setReviewNote] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [showMapModal, setShowMapModal] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [originalMeta, setOriginalMeta] = useState(null)
  const [chosenLinemanId, setChosenLinemanId] = useState(null)

  useEffect(() => {
    loadData()
  }, [reopenId])

  async function loadData() {
    setLoading(true)
    setError('')
    const supabase = createClient()

    const { data: reopenData, error: reopenError } = await supabase
      .from('reopen_requests')
      .select('*')
      .eq('reopen_id', reopenId)
      .single()

    if (reopenError) {
      setError(reopenError.message)
      setLoading(false)
      return
    }
    setReopen(reopenData)

    const { data: reportData } = await supabase
      .rpc('get_report_with_location', { p_report_id: reopenData.report_id })
      .single()
    setReport(reportData)

    const { data: meta } = await supabase
      .from('reports')
      .select('issue_code, video_url')
      .eq('report_id', reopenData.report_id)
      .maybeSingle()
    setOriginalMeta(meta)

    const { data: consumer } = await supabase
      .from('users')
      .select('first_name, last_name')
      .eq('id', reopenData.consumer_id)
      .single()
    if (consumer) setReporterName(`${consumer.first_name} ${consumer.last_name}`)

    const { data: allAssignments } = await supabase
      .from('job_assignments')
      .select('*')
      .eq('report_id', reopenData.report_id)
      .order('assigned_at', { ascending: true })

    const assignmentList = allAssignments || []
    const latestAssignment = assignmentList[assignmentList.length - 1] || null
    setOriginalAssignment(latestAssignment)
    setChosenLinemanId(null)

    const linemanIds = Array.from(new Set(assignmentList.map((a) => a.lineman_id)))
    let linemenMap = {}
    if (linemanIds.length > 0) {
      const { data } = await supabase
        .from('users')
        .select('id, first_name, last_name')
        .in('id', linemanIds)
      ;(data || []).forEach((u) => {
        linemenMap[u.id] = `${u.first_name} ${u.last_name}`
      })
    }

    const attempts = []
    for (const [index, a] of assignmentList.entries()) {
      const { data: logs } = await supabase
        .from('job_assignment_status_logs')
        .select('*')
        .eq('assignment_id', a.assignment_id)
        .order('changed_at', { ascending: true })

      const { data: review } = await supabase
        .from('qa_reviews')
        .select('*')
        .eq('assignment_id', a.assignment_id)
        .order('reviewed_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      let photoUrl = null
      if (a.photo_url) {
        const { data: signed } = await supabase.storage
          .from('assignment-proofs')
          .createSignedUrl(a.photo_url, 3600)
        if (signed) photoUrl = signed.signedUrl
      }

      attempts.push({
        ...a,
        attemptNumber: index + 1,
        isCurrent: index === assignmentList.length - 1,
        linemanName: linemenMap[a.lineman_id] || 'Unknown',
        logs: logs || [],
        review,
        photoUrl,
      })
    }
    setAllAttempts(attempts)

    if (reportData?.photo_url) {
      const { data } = await supabase.storage
        .from('report-photos')
        .createSignedUrl(reportData.photo_url, 3600)
      if (data) setOriginalPhotoUrl(data.signedUrl)
    }

    if (reopenData.photo_url) {
      const { data } = await supabase.storage
        .from('report-photos')
        .createSignedUrl(reopenData.photo_url, 3600)
      if (data) setNewPhotoUrl(data.signedUrl)
    }

    setLoading(false)
  }

  async function handleApprove() {
    setActionLoading(true)
    setError('')
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!originalAssignment) {
      setError('No original assignment found — cannot determine which lineman to re-notify.')
      setActionLoading(false)
      return
    }

    const { error: reopenErrorMsg } = await reopenAssignment({
      reportId: reopen.report_id,
      linemanId: chosenLinemanId || originalAssignment.lineman_id,
      reason: reopen.description,
      source: 'consumer',
    })

    if (reopenErrorMsg) {
      toast.error(reopenErrorMsg)
      setError(reopenErrorMsg)
      setActionLoading(false)
      return
    }

    const { error: statusError } = await supabase
      .from('reopen_requests')
      .update({
        status: 'approved',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('reopen_id', reopenId)

    if (statusError) {
      toast.error(statusError.message)
      setError(statusError.message)
      setActionLoading(false)
      return
    }

    toast.success('Reopen request approved')
    router.push('/supervisor/dispatch')
  }

  async function handleReject() {
    if (!reviewNote.trim()) {
      setError('Please provide a reason for rejecting this request.')
      return
    }
    setActionLoading(true)
    setError('')
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error: reopenError } = await supabase
      .from('reopen_requests')
      .update({
        status: 'rejected',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        review_note: reviewNote.trim(),
      })
      .eq('reopen_id', reopenId)

    if (reopenError) {
      toast.error(reopenError.message)
      setError(reopenError.message)
      setActionLoading(false)
      return
    }

    toast.success('Reopen request rejected')
    router.push('/supervisor/dispatch')
  }

  if (loading) return <PageLoading />

  if (error && !reopen) {
    return (
      <Alert className="">{error}</Alert>
    )
  }

  return (
    <div>
      <BackToDispatchLink withMarginBottom />

      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <div className="flex items-start justify-between gap-4">
          <TicketDetailHeader
            ticketNumber={report?.ticket_number}
            reporterName={reporterName}
            reopened
          />
          <button
            onClick={() => setShowMapModal(true)}
            className="text-sm text-blue-700 font-medium border border-blue-200 rounded-lg px-3 py-1.5 hover:bg-blue-50 whitespace-nowrap"
          >
            View Map
          </button>
        </div>
        <p className="text-xs text-gray-400">
          Reopen requested{' '}
          {new Date(reopen.requested_at).toLocaleString('en-PH', {
            month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
          })}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs font-bold text-gray-400 uppercase mb-2">
            Original Report
          </p>
          <ReporterInfo reportId={reopen.report_id} consumerId={reopen.consumer_id} />
          <p className="text-xs text-gray-400">
            Reported{' '}
            {new Date(report?.created_at).toLocaleString('en-PH', {
              month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })}
          </p>
          <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3 mt-2 mb-3">
            "{report?.report_details}"
          </p>
          <PhotoDropdown label="Original Photo" photoUrl={originalPhotoUrl} />
          <p className="text-xs text-gray-400 mt-3">
            Category: <span className="text-gray-900 font-medium">{issueLabel(originalMeta?.issue_code)}</span>
          </p>
          <div className="mt-2">
            <VideoDropdown label="Original Video" bucket="report-photos" path={originalMeta?.video_url} />
          </div>
        </div>

        <div className="bg-white rounded-xl border-2 border-amber-300 p-5">
          <p className="text-xs font-bold text-amber-700 uppercase mb-2">
            Reopen Request — New Details
          </p>
          <p className="text-xs text-gray-400 mb-2">
            Requested{' '}
            {new Date(reopen.requested_at).toLocaleString('en-PH', {
              month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })}
          </p>
          <p className="text-sm text-gray-700 bg-amber-50 rounded-lg p-3 mb-3">
            "{reopen.description}"
          </p>
          <PhotoDropdown label="Reopen Photo" photoUrl={newPhotoUrl} />
          <div className="mt-2">
            <VideoDropdown label="Reopen Video" bucket="report-photos" path={reopen.video_url} />
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div>
          {allAttempts.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className="group flex items-center justify-between w-full bg-white rounded-xl border border-gray-200 px-5 py-4 text-xs font-bold text-gray-900 shadow-sm transition-colors hover:border-blue-200 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <span>Job Order History ({allAttempts.length})</span>
                <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm whitespace-nowrap group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-700">
                  {showHistory ? 'Hide ▲' : 'View ▾'}
                </span>
              </button>
              {showHistory && (
                <div className="mt-4 space-y-4">
                  {allAttempts.map((a) => (
                    <AttemptReviewCard key={a.assignment_id} attempt={a} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {originalAssignment && (
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <ReopenLinemanSelect
              reportId={reopen.report_id}
              originalLinemanId={originalAssignment.lineman_id}
              value={chosenLinemanId}
              onChange={setChosenLinemanId}
            />
          </div>
        )}
      </div>

      <Alert className="mt-6">{error}</Alert>

      {!showRejectBox ? (
        <div className="mt-6 max-w-2xl">
          <div className="flex gap-3">
            <button
              onClick={() => setShowRejectBox(true)}
              disabled={actionLoading}
              className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-sm py-3 rounded-lg border border-red-200"
            >
              Reject Request
            </button>
            <button
              onClick={handleApprove}
              disabled={actionLoading}
              className="flex-1 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm py-3 rounded-lg"
            >
              {actionLoading ? 'Approving…' : 'Approve Reopen'}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mt-6 max-w-2xl">
          <label className="block text-xs font-bold tracking-wide text-gray-600 mb-1.5">
            REASON FOR REJECTION
          </label>
          <textarea
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            rows={3}
            placeholder="Explain why this reopen request is being denied…"
            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm placeholder-gray-400 mb-3"
          />
          <div className="flex gap-3">
            <button
              onClick={handleReject}
              disabled={actionLoading}
              className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm py-2.5 rounded-lg"
            >
              {actionLoading ? 'Submitting…' : 'Confirm Rejection'}
            </button>
            <button
              onClick={() => setShowRejectBox(false)}
              disabled={actionLoading}
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm py-2.5 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showMapModal && (
        <MapModal
          lat={report?.lat}
          lng={report?.lng}
          label={report?.nearest_landmark || report?.barangay}
          onClose={() => setShowMapModal(false)}
        />
      )}
    </div>
  )
}
