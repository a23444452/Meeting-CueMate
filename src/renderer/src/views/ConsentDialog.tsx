import { useState } from 'react'

export function ConsentDialog({ onAccept, onCancel }: { onAccept(): void; onCancel(): void }) {
  const [checked, setChecked] = useState(false)
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="dialog">
        <h2>開始錄音前</h2>
        <p>Meeting CueMate 會擷取你的麥克風和電腦播放的聲音，並送到你設定的語音轉文字服務。</p>
        <ul>
          <li>請先告知與會者你會使用 AI 助理做轉錄，並取得同意。</li>
          <li>請遵守公司政策與當地錄音相關法規。</li>
          <li>建議戴耳機，避免喇叭聲音被麥克風重複收進來。</li>
        </ul>
        <label className="radio">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          我了解，並會在使用前取得與會者同意
        </label>
        <div className="actions">
          <button disabled={!checked} onClick={onAccept}>
            開始
          </button>
          <button className="secondary" onClick={onCancel}>
            取消
          </button>
        </div>
      </div>
    </div>
  )
}
