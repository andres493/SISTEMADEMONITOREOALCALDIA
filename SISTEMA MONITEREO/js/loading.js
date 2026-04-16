        (function() {
            function hideLoadingOverlay() {
                const loading = document.getElementById('loadingOverlay');
                if (!loading) return;

                loading.style.opacity = '0';
                loading.style.pointerEvents = 'none';

                setTimeout(() => {
                    loading.style.display = 'none';
                }, 250);
            }

            window.hideLoadingOverlay = hideLoadingOverlay;

            document.addEventListener('DOMContentLoaded', () => {
                setTimeout(hideLoadingOverlay, 1200);
            }, { once: true });

            window.addEventListener('load', hideLoadingOverlay, { once: true });
            setTimeout(hideLoadingOverlay, 3500);
        })();
