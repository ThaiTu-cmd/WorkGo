import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import React, { useState } from 'react';
import { Star, CheckCircle } from 'lucide-react';
import styles from './ReviewsSection.module.css';
export default function ReviewsSection({
  reviews = [],
  avgRating = 5.0,
  reviewCount = 0
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const [filterRating, setFilterRating] = useState('ALL');
  const filteredReviews = reviews.filter(r => {
    if (filterRating === 'ALL') return true;
    return r.rating === Number(filterRating);
  });
  const ratingBars = [5, 4, 3, 2, 1].map(star => {
    const count = reviews.filter(review => review.rating === star).length;
    return { star, count, pct: reviews.length ? (count / reviews.length) * 100 : 0 };
  });
  return <section className={styles.reviewsSection}>
      <h2 className={styles.sectionTitle}>{tr("m1545")}{reviewCount})
      </h2>

      {/* Summary Score & Distribution Bars */}
      <div className={styles.summaryCard}>
        <div className={styles.scoreBlock}>
          <div className={styles.bigScore}>{avgRating}</div>
          <div className={styles.starsRow}>
            {[...Array(5)].map((_, i) => <Star key={i} size={18} className={styles.starFill} />)}
          </div>
          <div className={styles.scoreLabel}>{tr("m1546")}{reviewCount}{tr("m1547")}</div>
        </div>

        <div className={styles.distributionBlock}>
          {ratingBars.map(bar => <div key={bar.star} className={styles.barRow}>
              <span className={styles.barLabel}>{bar.star} {" "}{uiCopy('cf20f5b0dfb')}</span>
              <div className={styles.barTrack}>
                <div className={styles.barFill} style={{
              width: `${bar.pct}%`
            }} />
              </div>
              <span className={styles.barCount}>({bar.count})</span>
            </div>)}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className={styles.filterTabs}>
        <button type="button" className={`${styles.filterBtn} ${filterRating === 'ALL' ? styles.filterActive : ''}`} onClick={() => setFilterRating('ALL')}>{tr("m1548")}{reviews.length})
        </button>
        <button type="button" className={`${styles.filterBtn} ${filterRating === '5' ? styles.filterActive : ''}`} onClick={() => setFilterRating('5')}>
          {uiCopy('c7e001ab380')}</button>
      </div>

      {/* Reviews List */}
      <div className={styles.reviewsList}>
        {filteredReviews.map(rev => <div key={rev.id} className={styles.reviewCard}>
            <div className={styles.reviewHeader}>
              {rev.avatar && <img src={rev.avatar} alt={rev.author} className={styles.reviewerAvatar} />}
              <div className={styles.reviewerMeta}>
                <div className={styles.reviewerTop}>
                  <strong className={styles.reviewerName}>{rev.author}</strong>
                  <span className={styles.verifiedTag}>
                    <CheckCircle size={12} />{tr("m965")}</span>
                </div>
                <div className={styles.ratingAndDate}>
                  <div className={styles.starsInline}>
                    {[...Array(rev.rating || 5)].map((_, i) => <Star key={i} size={13} className={styles.starSmall} />)}
                  </div>
                  <span className={styles.dot}>•</span>
                  <span className={styles.reviewDate}>{rev.date}</span>
                </div>
              </div>
            </div>

            {rev.packageUsed && <div className={styles.packageUsedBadge}>{tr("m966")}<strong>{rev.packageUsed}</strong>
              </div>}

            <p className={styles.reviewComment}>{rev.comment}</p>

          </div>)}
      </div>
    </section>;
}
