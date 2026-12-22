$(document).ready(() => {
    google.charts.load('current', { 'packages': ['corechart'] });

    $.get("/api/stats", results => {
        var rawData = results.map(x => {
            return [new Date(x.timestamp), x.guildCount];
        });

        google.charts.setOnLoadCallback(drawChart);

        function drawChart() {
            var dataArr = [["Time", "Server count"]];
            dataArr = dataArr.concat(rawData);

            var data = google.visualization.arrayToDataTable(dataArr);

            var options = {
                title: 'Server count',
                curveType: 'function',
                legend: { position: 'bottom' },
                chartArea: { width: '90%', height: '80%' },
                hAxis: {
                    format: "HH:mm dd.MM.yyyy"
                }
            };

            var chart = new google.visualization.LineChart(document.getElementById('curve_chart'));

            chart.draw(data, options);
        }
    });

    $.get("/api/guilds", (results) => {
        {
            var admin = results.filter(x => x.adminPerm).length;
            var noAdmin = results.length - admin;

            google.charts.setOnLoadCallback(drawChart);

            function drawChart() {
                var data = google.visualization.arrayToDataTable([
                    ["Admin/no admin", "Count"],
                    ["Admin permission", admin],
                    ["No admin permission", noAdmin]
                ]);

                var options = {
                    title: "Admin permission",
                    width: $(window).width() / 2,
                    height: $(window).height() / 2.5
                }

                var chart = new google.visualization.PieChart(document.getElementById('piechart'));

                chart.draw(data, options);
            }
        }

        {
            var prefixes = {};
            results.forEach(x => prefixes[x.prefix] ? prefixes[x.prefix]++ : prefixes[x.prefix] = 1);
            prefixes = Object.entries(prefixes).sort((a, b) => b[1] - a[1]);

            console.log(results.map(x => x.prefix))

            google.charts.setOnLoadCallback(drawChart);

            var rawData = [["Prefix", "Count"]];
            rawData = rawData.concat(prefixes);

            function drawChart() {
                var data = google.visualization.arrayToDataTable(rawData);

                var options = {
                    title: "Prefixes",
                    width: $(window).width() / 2 - 100,
                    height: $(window).height() / 2.5
                }

                var chart = new google.visualization.PieChart(document.getElementById('piechart2'));

                chart.draw(data, options);
            }
        }

        $("#detailed>#content").html(`Current servers: ${results.length}<br>
        Total members on all servers: ${results.map(x => x.memberCount).reduce((a, b) => a + b)}<br>
        Highest member count: ${results.map(x => x.memberCount).sort((a, b) => b - a)[0]}<br>
        Average prefix length: ${results.map(x => x.prefix.length).reduce((a, b) => a + b) / results.length} chars<br>
        Average server name length: ${(results.map(x => x.name.length).reduce((a, b) => a + b) / results.length).toFixed(2)} chars`);
    })
});