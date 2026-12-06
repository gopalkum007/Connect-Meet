import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  getAllRecordingsFromDB,
  deleteRecordingFromDB,
  triggerLocalSystemDownload,
  saveRecordingToChosenLocation,
  formatFileSize,
  getRecordingExtension
} from '../../utils/recordingStorage.js';
import { Play, Download, FolderDown, Trash2, Video, Clock, Film, HardDrive } from 'lucide-react';

const RecordingsModal = ({ isOpen, onClose }) => {
  const { addToast } = useToast();
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [selectedVideoUrl, setSelectedVideoUrl] = useState('');

  const supportsFilePicker = typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';

  const loadRecordings = useCallback(async () => {
    setLoading(true);
    try {
      const saved = await getAllRecordingsFromDB();
      setRecordings(saved);
    } catch (e) {
      console.error('Failed to load recordings:', e);
      setRecordings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadRecordings();
    } else {
      setSelectedVideo(null);
    }
  }, [isOpen, loadRecordings]);

  // Create and revoke object URL only for the currently playing video
  useEffect(() => {
    if (!selectedVideo?.blob) {
      setSelectedVideoUrl('');
      return;
    }

    const objectUrl = URL.createObjectURL(selectedVideo.blob);
    setSelectedVideoUrl(objectUrl);

    return () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch (e) {}
    };
  }, [selectedVideo]);

  const handleDelete = async (id) => {
    try {
      await deleteRecordingFromDB(id);
      setRecordings((prev) => prev.filter((r) => r.id !== id));
      if (selectedVideo?.id === id) {
        setSelectedVideo(null);
      }
      addToast('Recording deleted.', 'info');
    } catch (e) {
      addToast('Failed to delete recording.', 'error');
    }
  };

  const getSafeFileName = (rec) => {
    if (rec.fileName) return rec.fileName;
    const ext = getRecordingExtension(rec.mimeType || rec.blob?.type);
    const base = (rec.title || 'Meeting-Recording').replace(/[^a-zA-Z0-9_-]+/g, '-');
    return `${base}.${ext}`;
  };

  const handleDownload = (rec) => {
    if (!rec?.blob) {
      addToast('Recording file data is unavailable.', 'error');
      return;
    }
    const fileName = getSafeFileName(rec);
    const ok = triggerLocalSystemDownload(rec.blob, fileName);
    if (ok) {
      addToast(`Saved "${fileName}" to your Downloads folder.`, 'success');
    }
  };

  const handleSaveAs = async (rec) => {
    if (!rec?.blob) {
      addToast('Recording file data is unavailable.', 'error');
      return;
    }
    const fileName = getSafeFileName(rec);
    const result = await saveRecordingToChosenLocation(rec.blob, fileName, rec.mimeType);
    if (result.saved) {
      addToast(
        result.method === 'picker'
          ? `Saved "${fileName}" to your selected folder.`
          : `Saved "${fileName}" to your Downloads folder.`,
        'success'
      );
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Local Meeting Recordings">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '380px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '10px 14px',
          borderRadius: 'var(--radius-md)',
          background: 'rgba(99, 102, 241, 0.08)',
          border: '1px solid rgba(99, 102, 241, 0.2)',
          fontSize: '0.84rem',
          color: 'var(--text-muted)',
          lineHeight: 1.45
        }}>
          <HardDrive size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span>
            Recordings are automatically saved to your device&apos;s <strong>Downloads</strong> folder when stopped and stored locally in this browser for playback or saving to another folder.
          </span>
        </div>

        {selectedVideo ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text)' }}>
                Playing: {selectedVideo.title}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                {supportsFilePicker && (
                  <Button variant="outline" size="small" onClick={() => handleSaveAs(selectedVideo)}>
                    <FolderDown size={14} /> Save As
                  </Button>
                )}
                <Button variant="outline" size="small" onClick={() => handleDownload(selectedVideo)}>
                  <Download size={14} /> Download
                </Button>
                <Button variant="outline" size="small" onClick={() => setSelectedVideo(null)}>
                  Back to List
                </Button>
              </div>
            </div>
            <video
              src={selectedVideoUrl}
              controls
              autoPlay
              style={{
                width: '100%',
                maxHeight: '320px',
                borderRadius: 'var(--radius-md)',
                background: '#000000'
              }}
            />
          </div>
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Loading saved recordings...
          </div>
        ) : recordings.length === 0 ? (
          <div style={{
            textAlign: 'center',
            padding: '48px 20px',
            background: 'var(--background)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}>
            <Film size={44} style={{ color: 'var(--primary)', opacity: 0.5, marginBottom: '12px' }} />
            <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)' }}>No Recordings Found</h4>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '6px', maxWidth: '420px', lineHeight: 1.5 }}>
              You haven&apos;t recorded any meeting sessions yet. Start a meeting and click the <strong>Record</strong> button in the bottom control toolbar — when you stop recording, it saves directly to your computer!
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '340px', overflowY: 'auto' }}>
            {recordings.map((rec) => (
              <div
                key={rec.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                  padding: '14px 18px',
                  background: 'var(--background)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: 'rgba(99, 102, 241, 0.1)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Video size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text)', wordBreak: 'break-word' }}>
                      {rec.title || 'Meeting Recording'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                      <span><Clock size={12} style={{ display: 'inline', marginRight: '4px' }} />{rec.date}</span>
                      {rec.duration && <span>Duration: {rec.duration}</span>}
                      {rec.size > 0 && <span>Size: {formatFileSize(rec.size)}</span>}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                  <Button
                    variant="primary"
                    size="small"
                    onClick={() => setSelectedVideo(rec)}
                  >
                    <Play size={14} /> Play
                  </Button>
                  {supportsFilePicker && (
                    <Button
                      variant="outline"
                      size="small"
                      onClick={() => handleSaveAs(rec)}
                      title="Choose folder on your system"
                    >
                      <FolderDown size={14} /> Save As
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="small"
                    onClick={() => handleDownload(rec)}
                    title="Download to Downloads folder"
                  >
                    <Download size={14} />
                  </Button>
                  <Button
                    variant="danger"
                    size="small"
                    onClick={() => handleDelete(rec.id)}
                    style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--error)', border: '1px solid rgba(239, 68, 68, 0.2)' }}
                    title="Delete recording"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default RecordingsModal;
