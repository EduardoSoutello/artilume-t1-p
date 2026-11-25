import React, { useEffect } from 'react';
import { Code2, ExternalLink, Globe, Instagram, X } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LINKS = {
  instagram: {
    label: '@tentak.tec',
    url: 'https://www.instagram.com/tentak.tec/',
    subtitle: 'Instagram oficial · projetos, bastidores e novidades'
  },
  website: {
    label: 'www.tentak.group',
    url: 'https://www.tentak.group',
    subtitle: 'Site oficial · soluções digitais, tecnologia e criatividade'
  }
};

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleOpenExternal = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    if (window.artilumeDesktop?.openExternal) {
      e.preventDefault();
      void window.artilumeDesktop.openExternal(url);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="about-modal-title" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-brand">
            <span className="tentak-badge">TENTAK</span>
            <div>
              <h2 id="about-modal-title">Quem Somos</h2>
              <p className="modal-subtitle">Tecnologia e Criatividade · Projeto Open-Source</p>
            </div>
          </div>
          <button type="button" className="tb-btn icon-only" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p>
            O <strong>Artilume T1-P Studio</strong> é desenvolvido pela <strong>Tentak</strong> — conectando
            tecnologia e criatividade para criar soluções digitais, identidades visuais de impacto e sistemas sob
            medida.
          </p>

          <div className="opensource-box">
            <Code2 size={18} className="opensource-icon" />
            <div>
              <strong>Iniciativa Open-Source para a Comunidade Maker</strong>
              <p>
                Criado para oferecer controle moderno e multiplataforma (Windows e Android) para gravadoras a laser
                GRBL-ESP32, mantendo o celular conectado à internet e trazendo fluxo estilo LightBurn acessível a
                todos.
              </p>
            </div>
          </div>

          <div className="about-links">
            <a
              className="about-link-card"
              href={LINKS.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleOpenExternal(e, LINKS.instagram.url)}
            >
              <Instagram size={18} className="link-icon ig" />
              <div className="link-text">
                <strong>{LINKS.instagram.label}</strong>
                <span>{LINKS.instagram.subtitle}</span>
              </div>
              <ExternalLink size={14} className="link-ext" />
            </a>

            <a
              className="about-link-card"
              href={LINKS.website.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleOpenExternal(e, LINKS.website.url)}
            >
              <Globe size={18} className="link-icon web" />
              <div className="link-text">
                <strong>{LINKS.website.label}</strong>
                <span>{LINKS.website.subtitle}</span>
              </div>
              <ExternalLink size={14} className="link-ext" />
            </a>
          </div>
        </div>

        <div className="modal-footer">
          <span>Artilume T1-P Studio · 150×200 mm · GRBL 1.1</span>
          <button type="button" className="tb-btn primary" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};