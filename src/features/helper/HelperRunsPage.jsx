import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { useLiveQuery } from '../../components/useAsync'
import { api } from '../../services/api'
import { translate as t } from '../../lib/i18n'

export function HelperRunsPage() {
  const { data, error, loading } = useLiveQuery(() => api.listMyHistory())
  return (
    <>
      <Link to="/helper" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回 Helper')}</Link>
      <h1 className="page-title">{t('我的代買團')}</h1>
      {loading && <Loading>{t('讀取中…')}</Loading>}
      <Feedback>{error}</Feedback>
      {data && data.as_helper.length === 0 && <p className="muted">{t('還沒有代買紀錄。')}<Link to="/helper/create">{t('發起第一個代買團')}</Link></p>}
      <div className="stack workspace-section">
        {data?.as_helper.map((run) => (
          <RunCard key={run.id} run={run} action={<Link className="button button--secondary" to={`/helper/runs/${run.id}`}>{t('查看詳情')}</Link>} />
        ))}
      </div>
    </>
  )
}
